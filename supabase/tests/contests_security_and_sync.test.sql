-- Security & Integrity Verification for Contest Calendar Schema
-- Can be executed inside a rolled-back transaction against a live or local Postgres instance.

begin;

-- 1. Verify RLS is enabled on public contest tables and private tables
do $$
declare
  v_rls_count integer;
begin
  select count(*)
    into v_rls_count
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where (n.nspname = 'public' and c.relname in ('contests', 'contest_sync_status') and c.relrowsecurity = true)
      or (n.nspname = 'private' and c.relname in ('contest_sync_locks', 'contest_sync_runs') and c.relrowsecurity = true);

  if v_rls_count <> 4 then
    raise exception 'Expected RLS enabled on all 4 contest tables, got %', v_rls_count;
  end if;
end;
$$;

-- 2. Verify anon and authenticated cannot insert/update/delete contests or sync status, or call lock RPCs
do $$
declare
  v_can_write boolean;
  v_can_exec boolean;
begin
  select (
    has_table_privilege('anon', 'public.contests', 'INSERT')
    or has_table_privilege('anon', 'public.contests', 'UPDATE')
    or has_table_privilege('anon', 'public.contests', 'DELETE')
    or has_table_privilege('authenticated', 'public.contests', 'INSERT')
    or has_table_privilege('authenticated', 'public.contests', 'UPDATE')
    or has_table_privilege('authenticated', 'public.contests', 'DELETE')
    or has_table_privilege('anon', 'public.contest_sync_status', 'INSERT')
    or has_table_privilege('authenticated', 'public.contest_sync_status', 'UPDATE')
  ) into v_can_write;

  if v_can_write then
    raise exception 'Client roles must not have write privileges on contest tables';
  end if;

  select (
    has_function_privilege('anon', 'public.acquire_contest_sync_lock(text, integer)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.acquire_contest_sync_lock(text, integer)', 'EXECUTE')
    or has_function_privilege('anon', 'public.release_contest_sync_lock(text, uuid, jsonb, timestamptz)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.release_contest_sync_lock(text, uuid, jsonb, timestamptz)', 'EXECUTE')
  ) into v_can_exec;

  if v_can_exec then
    raise exception 'Client roles must not be able to execute sync lock RPCs';
  end if;
end;
$$;

-- 3. Verify constraints reject invalid URL, platform, and inverted timestamps
do $$
begin
  begin
    insert into public.contests (external_id, platform, title, contest_url, starts_at, ends_at, duration_seconds)
    values ('bad-url', 'leetcode', 'Bad URL', 'http://leetcode.com/contest/1', now(), now() + interval '1 hour', 3600);
    raise exception 'Expected https check constraint to reject http:// URL';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.contests (external_id, platform, title, contest_url, starts_at, ends_at, duration_seconds)
    values ('bad-platform', 'atcoder', 'Unsupported', 'https://atcoder.jp', now(), now() + interval '1 hour', 3600);
    raise exception 'Expected platform check constraint to reject atcoder';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.contests (external_id, platform, title, contest_url, starts_at, ends_at, duration_seconds)
    values ('bad-range', 'codeforces', 'Inverted', 'https://codeforces.com/contests', now() + interval '1 hour', now(), 3600);
    raise exception 'Expected time range check constraint to reject ends_at <= starts_at';
  exception when check_violation then
    null;
  end;
end;
$$;

-- 4. Verify atomic lock acquisition & exclusion
do $$
declare
  v_first record;
  v_second record;
  v_released boolean;
  v_third record;
begin
  select * into v_first from public.acquire_contest_sync_lock('test-source', 120);
  if not v_first.acquired or v_first.lock_token is null then
    raise exception 'Expected initial lock acquisition to succeed';
  end if;

  select * into v_second from public.acquire_contest_sync_lock('test-source', 120);
  if v_second.acquired then
    raise exception 'Expected concurrent lock acquisition while held to be rejected';
  end if;

  v_released := public.release_contest_sync_lock('test-source', v_first.lock_token, '{"leetcode": 102}'::jsonb, now());
  if not v_released then
    raise exception 'Expected lock release with matching token to succeed';
  end if;

  select * into v_third from public.acquire_contest_sync_lock('test-source', 120);
  if not v_third.acquired or (v_third.resource_ids->>'leetcode')::int <> 102 then
    raise exception 'Expected re-acquisition after release with persisted resource_ids';
  end if;
end;
$$;

rollback;
