-- ==========================================================================
-- CONTEST CALENDAR SCHEMA, LOCKS, RLS POLICIES & CRON SCHEDULER
-- ==========================================================================

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to postgres, service_role;

-- Enable pg_cron and pg_net for automated 30-minute contest syncing
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- --------------------------------------------------------------------------
-- 1. Public Contest Catalog
-- --------------------------------------------------------------------------
create table if not exists public.contests (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'clist',
  external_id text not null,
  platform text not null check (platform in ('leetcode', 'codechef', 'codeforces')),
  title text not null,
  contest_url text not null check (contest_url ~ '^https://'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds > 0),
  is_cancelled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint contests_source_external_id_key unique (source, external_id),
  constraint contests_valid_time_range check (ends_at > starts_at)
);

create index if not exists idx_contests_time_window
  on public.contests (starts_at asc, ends_at asc);

create index if not exists idx_contests_platform_starts_at
  on public.contests (platform, starts_at asc);

create index if not exists idx_contests_last_seen_at
  on public.contests (last_seen_at asc);

drop trigger if exists trg_contests_updated_at on public.contests;
create trigger trg_contests_updated_at
  before update on public.contests
  for each row execute function public.handle_updated_at();

revoke all on table public.contests from public, anon, authenticated;
grant select on table public.contests to anon, authenticated;
grant all on table public.contests to service_role;

alter table public.contests enable row level security;

drop policy if exists "Anon can read contests" on public.contests;
create policy "Anon can read contests"
  on public.contests for select
  to anon
  using (true);

drop policy if exists "Authenticated users can read contests" on public.contests;
create policy "Authenticated users can read contests"
  on public.contests for select
  to authenticated
  using (true);

-- --------------------------------------------------------------------------
-- 2. Public Sanitized Sync Freshness Status
-- --------------------------------------------------------------------------
create table if not exists public.contest_sync_status (
  source text primary key,
  last_attempted_at timestamptz,
  last_successful_at timestamptz,
  last_status text not null default 'idle' check (last_status in ('idle', 'running', 'success', 'partial', 'error')),
  sanitized_error text,
  records_inserted integer not null default 0,
  records_updated integer not null default 0,
  records_total integer not null default 0,
  platform_freshness jsonb not null default '{}'::jsonb,
  horizon_start timestamptz,
  horizon_end timestamptz,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_contest_sync_status_updated_at on public.contest_sync_status;
create trigger trg_contest_sync_status_updated_at
  before update on public.contest_sync_status
  for each row execute function public.handle_updated_at();

insert into public.contest_sync_status (source, last_status)
values ('clist', 'idle')
on conflict (source) do nothing;

revoke all on table public.contest_sync_status from public, anon, authenticated;
grant select on table public.contest_sync_status to anon, authenticated;
grant all on table public.contest_sync_status to service_role;

alter table public.contest_sync_status enable row level security;

drop policy if exists "Anon can read contest sync status" on public.contest_sync_status;
create policy "Anon can read contest sync status"
  on public.contest_sync_status for select
  to anon
  using (true);

drop policy if exists "Authenticated users can read contest sync status" on public.contest_sync_status;
create policy "Authenticated users can read contest sync status"
  on public.contest_sync_status for select
  to authenticated
  using (true);

-- --------------------------------------------------------------------------
-- 3. Private Sync Locks, Resource Cache & Operational Run Log
-- --------------------------------------------------------------------------
create table if not exists private.contest_sync_locks (
  source text primary key,
  locked_until timestamptz not null default to_timestamp(0),
  lock_token uuid,
  resource_ids jsonb,
  resource_ids_fetched_at timestamptz,
  updated_at timestamptz not null default now()
);

revoke all on table private.contest_sync_locks from public, anon, authenticated;
grant all on table private.contest_sync_locks to postgres, service_role;
alter table private.contest_sync_locks enable row level security;

create table if not exists private.contest_sync_runs (
  id bigserial primary key,
  source text not null,
  trigger_source text not null default 'manual',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null check (status in ('running', 'success', 'partial', 'error', 'skipped_locked')),
  fetched_count integer not null default 0,
  inserted_count integer not null default 0,
  updated_count integer not null default 0,
  pruned_count integer not null default 0,
  error_code text,
  error_summary text
);

create index if not exists idx_private_contest_sync_runs_started_at
  on private.contest_sync_runs (started_at desc);

revoke all on table private.contest_sync_runs from public, anon, authenticated;
grant all on table private.contest_sync_runs to postgres, service_role;
revoke all on sequence private.contest_sync_runs_id_seq from public, anon, authenticated;
grant all on sequence private.contest_sync_runs_id_seq to postgres, service_role;
alter table private.contest_sync_runs enable row level security;

-- --------------------------------------------------------------------------
-- 4. Service-Role-Only Lock & Cache RPCs (for Edge Function orchestration)
-- --------------------------------------------------------------------------
create or replace function public.acquire_contest_sync_lock(
  p_source text,
  p_ttl_seconds integer default 180
)
returns table (
  acquired boolean,
  lock_token uuid,
  resource_ids jsonb,
  resource_ids_fetched_at timestamptz
)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_token uuid := gen_random_uuid();
  v_ttl integer := greatest(30, least(coalesce(p_ttl_seconds, 180), 900));
  v_row private.contest_sync_locks%rowtype;
begin
  insert into private.contest_sync_locks (source, locked_until, lock_token, updated_at)
  values (p_source, to_timestamp(0), null, v_now)
  on conflict (source) do nothing;

  select *
    into v_row
    from private.contest_sync_locks
   where source = p_source
   for update;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return query select false, null::uuid, v_row.resource_ids, v_row.resource_ids_fetched_at;
    return;
  end if;

  update private.contest_sync_locks
     set locked_until = v_now + make_interval(secs => v_ttl),
         lock_token = v_token,
         updated_at = v_now
   where source = p_source;

  return query select true, v_token, v_row.resource_ids, v_row.resource_ids_fetched_at;
end;
$$;

create or replace function public.release_contest_sync_lock(
  p_source text,
  p_lock_token uuid,
  p_resource_ids jsonb default null,
  p_resource_ids_fetched_at timestamptz default null
)
returns boolean
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_updated integer := 0;
begin
  update private.contest_sync_locks
     set locked_until = to_timestamp(0),
         lock_token = null,
         resource_ids = coalesce(p_resource_ids, resource_ids),
         resource_ids_fetched_at = coalesce(p_resource_ids_fetched_at, resource_ids_fetched_at),
         updated_at = v_now
   where source = p_source
     and lock_token = p_lock_token;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

create or replace function public.record_contest_sync_run(
  p_source text,
  p_trigger_source text,
  p_status text,
  p_fetched_count integer default 0,
  p_inserted_count integer default 0,
  p_updated_count integer default 0,
  p_pruned_count integer default 0,
  p_error_code text default null,
  p_error_summary text default null
)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  insert into private.contest_sync_runs (
    source,
    trigger_source,
    started_at,
    finished_at,
    status,
    fetched_count,
    inserted_count,
    updated_count,
    pruned_count,
    error_code,
    error_summary
  ) values (
    p_source,
    coalesce(nullif(trim(p_trigger_source), ''), 'manual'),
    now(),
    now(),
    p_status,
    greatest(0, coalesce(p_fetched_count, 0)),
    greatest(0, coalesce(p_inserted_count, 0)),
    greatest(0, coalesce(p_updated_count, 0)),
    greatest(0, coalesce(p_pruned_count, 0)),
    p_error_code,
    p_error_summary
  );

  -- Retain only the most recent 200 private sync run logs per source
  delete from private.contest_sync_runs
   where source = p_source
     and id not in (
       select id
         from private.contest_sync_runs
        where source = p_source
        order by started_at desc, id desc
        limit 200
     );
end;
$$;

revoke all on function public.acquire_contest_sync_lock(text, integer) from public, anon, authenticated;
grant execute on function public.acquire_contest_sync_lock(text, integer) to service_role;

revoke all on function public.release_contest_sync_lock(text, uuid, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.release_contest_sync_lock(text, uuid, jsonb, timestamptz) to service_role;

revoke all on function public.record_contest_sync_run(text, text, text, integer, integer, integer, integer, text, text) from public, anon, authenticated;
grant execute on function public.record_contest_sync_run(text, text, text, integer, integer, integer, integer, text, text) to service_role;

-- --------------------------------------------------------------------------
-- 5. Automated 30-Minute Sync Scheduler via Vault + pg_cron + pg_net
-- --------------------------------------------------------------------------
create or replace function private.invoke_sync_contests()
returns bigint
language plpgsql
security definer
set search_path = private, public, extensions, vault, pg_temp
as $$
declare
  v_project_url text;
  v_sync_token text;
  v_request_id bigint;
begin
  select decrypted_secret
    into v_project_url
    from vault.decrypted_secrets
   where name = 'project_url'
   limit 1;

  select decrypted_secret
    into v_sync_token
    from vault.decrypted_secrets
   where name = 'sync_contests_auth_token'
   limit 1;

  if v_project_url is null or length(trim(v_project_url)) = 0
     or v_sync_token is null or length(trim(v_sync_token)) = 0 then
    insert into private.contest_sync_runs (
      source,
      trigger_source,
      status,
      error_code,
      error_summary,
      finished_at
    ) values (
      'clist',
      'pg_cron',
      'error',
      'VAULT_SECRET_MISSING',
      'Scheduler invoked before Vault secrets (project_url / sync_contests_auth_token) were configured.',
      now()
    );
    return null;
  end if;

  select net.http_post(
    url := rtrim(v_project_url, '/') || '/functions/v1/sync-contests',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_sync_token,
      'x-sync-trigger', 'pg_cron'
    ),
    body := jsonb_build_object('trigger', 'pg_cron'),
    timeout_milliseconds := 25000
  )
  into v_request_id;

  return v_request_id;
end;
$$;

revoke all on function private.invoke_sync_contests() from public, anon, authenticated;
grant execute on function private.invoke_sync_contests() to postgres, service_role;

-- Ensure exactly one idempotent cron schedule exists for 30-minute contest syncing
do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job where jobname = 'sync-contests-every-30m'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'sync-contests-every-30m',
    '*/30 * * * *',
    $cron$select private.invoke_sync_contests();$cron$
  );
end;
$$;
