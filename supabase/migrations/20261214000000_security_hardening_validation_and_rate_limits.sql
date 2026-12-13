-- ==============================================================================
-- SI Sheet - Security Hardening: DB Validation, RPC Auth Hardening & Rate Limits
-- Migration: 20261214000000_security_hardening_validation_and_rate_limits.sql
--
-- 1. Adds shared, atomic DB-backed API rate limiting (private.api_rate_limits +
--    service_role-only public.enforce_api_rate_limit).
-- 2. Adds non-destructive server-side CHECK constraints for input bounds & URLs.
-- 3. Replaces unsafe `current_user in (...)` inside SECURITY DEFINER admin RPCs
--    with explicit JWT service_role / private.is_admin() / session_user checks,
--    and adds batch/length validation to admin_import_catalog & admin_edit_problem.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Shared Atomic Rate Limiting Infrastructure
-- ------------------------------------------------------------------------------
create table if not exists private.api_rate_limits (
  rate_key text primary key,
  request_count integer not null check (request_count >= 1),
  window_reset_at timestamptz not null
);

create index if not exists idx_api_rate_limits_window_reset_at
  on private.api_rate_limits (window_reset_at asc);

revoke all on table private.api_rate_limits from public, anon, authenticated;
grant all on table private.api_rate_limits to postgres, service_role;
alter table private.api_rate_limits enable row level security;

create or replace function public.enforce_api_rate_limit(
  p_rate_key text,
  p_max_requests integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_key text := trim(coalesce(p_rate_key, ''));
  v_max integer := greatest(1, coalesce(p_max_requests, 10));
  v_window integer := greatest(1, coalesce(p_window_seconds, 60));
  v_new_reset timestamptz := v_now + make_interval(secs => v_window);
  v_count integer;
  v_reset timestamptz;
  v_allowed boolean;
  v_retry_after integer;
begin
  if not (
    coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), '') = 'service_role'
    or coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '') = 'service_role'
    or session_user in ('postgres', 'supabase_admin')
  ) then
    raise exception 'Unauthorized: service_role privileges required.';
  end if;

  if v_key = '' or char_length(v_key) > 256 then
    raise exception 'Invalid rate limit key.';
  end if;

  -- Bounded cleanup of expired buckets so the table never grows unboundedly
  delete from private.api_rate_limits
  where ctid in (
    select ctid
    from private.api_rate_limits
    where window_reset_at < v_now - interval '5 minutes'
    limit 100
  );

  insert into private.api_rate_limits as rl (rate_key, request_count, window_reset_at)
  values (v_key, 1, v_new_reset)
  on conflict (rate_key) do update
    set request_count = case
          when rl.window_reset_at <= v_now then 1
          when rl.request_count < v_max then rl.request_count + 1
          else rl.request_count + 1
        end,
        window_reset_at = case
          when rl.window_reset_at <= v_now then v_new_reset
          else rl.window_reset_at
        end
  returning request_count, window_reset_at into v_count, v_reset;

  v_allowed := v_count <= v_max;
  v_retry_after := greatest(1, ceil(extract(epoch from (v_reset - v_now)))::integer);

  return jsonb_build_object(
    'allowed', v_allowed,
    'remaining', greatest(0, v_max - v_count),
    'retry_after_seconds', case when v_allowed then 0 else v_retry_after end
  );
end;
$$;

revoke all on function public.enforce_api_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.enforce_api_rate_limit(text, integer, integer) to service_role;

-- ------------------------------------------------------------------------------
-- 2. Server-Side Input Validation Constraints (Non-Destructive)
-- ------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_user_progress_notes_length') then
    alter table public.user_progress
      add constraint chk_user_progress_notes_length
      check (notes is null or char_length(notes) <= 10000);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_problems_title_length') then
    alter table public.problems
      add constraint chk_problems_title_length
      check (char_length(trim(title)) between 1 and 300);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_problems_url_valid') then
    alter table public.problems
      add constraint chk_problems_url_valid
      check (url ~* '^https?://[^\s]+$' and char_length(url) <= 1000);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_problems_platform_length') then
    alter table public.problems
      add constraint chk_problems_platform_length
      check (char_length(trim(platform)) between 1 and 100);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_topics_name_length') then
    alter table public.topics
      add constraint chk_topics_name_length
      check (char_length(trim(name)) between 1 and 120);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_profiles_display_name_length') then
    alter table public.profiles
      add constraint chk_profiles_display_name_length
      check (display_name is null or char_length(display_name) <= 120);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_profiles_avatar_url_valid') then
    alter table public.profiles
      add constraint chk_profiles_avatar_url_valid
      check (avatar_url is null or (avatar_url ~* '^https?://[^\s]+$' and char_length(avatar_url) <= 1000));
  end if;
end
$$;

-- ------------------------------------------------------------------------------
-- 3. Harden public.admin_edit_problem(jsonb)
-- ------------------------------------------------------------------------------
create or replace function public.admin_edit_problem(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_problem_id_input text;
  v_original_url text;
  v_problem_id uuid;
  v_title text;
  v_url text;
  v_platform text;
  v_topic_elem text;
  v_topic_name text;
  v_topic_slug text;
  v_topic_id uuid;
  v_topic_ids uuid[] := array[]::uuid[];
  v_topics_out text[] := array[]::text[];
  v_lab_elem text;
  v_lab_raw text;
  v_lab_date date;
  v_lab_title text;
  v_lab_id uuid;
  v_lab_ids uuid[] := array[]::uuid[];
  v_lab_dates_out text[] := array[]::text[];
begin
  -- 1. Defense-in-depth authorization check (never trust SECURITY DEFINER current_user)
  if not (
    private.is_admin()
    or coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), '') = 'service_role'
    or coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '') = 'service_role'
    or session_user in ('postgres', 'supabase_admin')
  ) then
    raise exception 'Unauthorized: Admin privileges required to edit catalog problems.';
  end if;

  -- 2. Extract inputs
  v_problem_id_input := trim(payload->>'problemId');
  v_original_url := trim(payload->>'originalUrl');
  v_title := trim(payload->>'title');
  v_url := trim(payload->>'url');
  v_platform := trim(payload->>'platform');

  -- 3. Validate required fields & bounds
  if v_title is null or v_title = '' then
    raise exception 'Problem title cannot be empty.';
  end if;
  if char_length(v_title) > 300 then
    raise exception 'Problem title must be 300 characters or fewer.';
  end if;

  if v_url is null or v_url = '' then
    raise exception 'Problem URL cannot be empty.';
  end if;
  if char_length(v_url) > 1000 or not (v_url ~* '^https?://[^\s]+$') then
    raise exception 'Please enter a valid HTTP/HTTPS URL (max 1000 characters).';
  end if;

  if v_platform is null or v_platform = '' or char_length(v_platform) > 100 then
    raise exception 'Platform is required (max 100 characters).';
  end if;

  if (payload ? 'topics') and jsonb_typeof(payload->'topics') = 'array' and jsonb_array_length(payload->'topics') > 20 then
    raise exception 'A problem cannot have more than 20 topics.';
  end if;

  if not (payload ? 'labDates') or jsonb_typeof(payload->'labDates') <> 'array' or jsonb_array_length(payload->'labDates') = 0 then
    raise exception 'At least one lab date assignment is required.';
  end if;
  if jsonb_array_length(payload->'labDates') > 50 then
    raise exception 'Too many lab date assignments (max 50).';
  end if;

  -- 4. Locate the existing problem to preserve its UUID
  if v_problem_id_input is not null and v_problem_id_input ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id into v_problem_id
    from public.problems
    where id = v_problem_id_input::uuid;
  end if;

  if v_problem_id is null and v_original_url is not null and v_original_url <> '' then
    select id into v_problem_id
    from public.problems
    where lower(trim(url)) = lower(v_original_url)
    limit 1;
  end if;

  if v_problem_id is null then
    select id into v_problem_id
    from public.problems
    where lower(trim(url)) = lower(v_url)
    limit 1;
  end if;

  if v_problem_id is null then
    raise exception 'Problem not found in catalog.';
  end if;

  -- 5. URL Conflict check
  if exists (
    select 1
    from public.problems
    where lower(trim(url)) = lower(v_url)
      and id <> v_problem_id
  ) then
    raise exception 'URL conflict: Another problem with URL "%" already exists in the catalog.', v_url;
  end if;

  -- 6. Update the problem record in-place (UUID is strictly preserved)
  update public.problems
  set title = v_title,
      url = v_url,
      platform = v_platform,
      updated_at = now()
  where id = v_problem_id;

  -- 7. Reconcile Topics
  if (payload ? 'topics') and jsonb_typeof(payload->'topics') = 'array' then
    for v_topic_elem in select * from jsonb_array_elements_text(payload->'topics')
    loop
      v_topic_name := trim(v_topic_elem);
      if char_length(v_topic_name) > 120 then
        raise exception 'Topic name must be 120 characters or fewer.';
      end if;
      if v_topic_name <> '' then
        v_topic_slug := private.slugify(v_topic_name);
        if v_topic_slug <> '' then
          select id into v_topic_id
          from public.topics
          where slug = v_topic_slug or lower(name) = lower(v_topic_name)
          limit 1;

          if v_topic_id is null then
            insert into public.topics (name, slug)
            values (v_topic_name, v_topic_slug)
            on conflict (slug) do update set name = excluded.name
            returning id into v_topic_id;
          end if;

          v_topic_ids := array_append(v_topic_ids, v_topic_id);
          v_topics_out := array_append(v_topics_out, v_topic_name);

          insert into public.problem_topics (problem_id, topic_id)
          values (v_problem_id, v_topic_id)
          on conflict (problem_id, topic_id) do nothing;
        end if;
      end if;
    end loop;
  end if;

  delete from public.problem_topics
  where problem_id = v_problem_id
    and not (topic_id = any(v_topic_ids));

  -- 8. Reconcile Lab Assignments
  for v_lab_elem in select * from jsonb_array_elements_text(payload->'labDates')
  loop
    v_lab_raw := trim(v_lab_elem);
    if v_lab_raw <> '' then
      v_lab_date := private.parse_lab_date(v_lab_raw);
      if v_lab_date is null then
        raise exception 'Invalid lab date format: "%".', v_lab_raw;
      end if;

      v_lab_title := 'Lab: ' || private.format_lab_date(v_lab_date);

      select id into v_lab_id
      from public.labs
      where lab_date = v_lab_date
      limit 1;

      if v_lab_id is null then
        insert into public.labs (lab_date, title)
        values (v_lab_date, v_lab_title)
        on conflict (lab_date) do update set title = coalesce(excluded.title, labs.title)
        returning id into v_lab_id;
      end if;

      v_lab_ids := array_append(v_lab_ids, v_lab_id);
      v_lab_dates_out := array_append(v_lab_dates_out, private.format_lab_date(v_lab_date));

      insert into public.lab_problems (lab_id, problem_id)
      values (v_lab_id, v_problem_id)
      on conflict (lab_id, problem_id) do nothing;
    end if;
  end loop;

  delete from public.lab_problems
  where problem_id = v_problem_id
    and not (lab_id = any(v_lab_ids));

  return jsonb_build_object(
    'ok', true,
    'problem', jsonb_build_object(
      'id', v_problem_id,
      'title', v_title,
      'url', v_url,
      'platform', v_platform,
      'topics', v_topics_out,
      'labDates', v_lab_dates_out
    )
  );
end;
$$;

revoke all on function public.admin_edit_problem(jsonb) from public, anon, authenticated;
grant execute on function public.admin_edit_problem(jsonb) to service_role;

-- ------------------------------------------------------------------------------
-- 4. Harden public.admin_import_catalog(jsonb)
-- ------------------------------------------------------------------------------
create or replace function public.admin_import_catalog(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_candidates jsonb;
  v_candidate jsonb;
  v_action text;
  v_title text;
  v_url text;
  v_platform text;
  v_existing_id_input text;
  v_lookup_url text;
  v_canonical_lookup text;
  v_canonical_url text;
  v_norm_title text;
  v_norm_platform text;
  v_problem_id uuid;
  v_topic_elem text;
  v_topic_name text;
  v_topic_slug text;
  v_topic_id uuid;
  v_lab_elem text;
  v_lab_raw text;
  v_lab_date date;
  v_parsed_lab_dates date[];
  v_lab_title text;
  v_lab_id uuid;
  v_row_inserted integer := 0;
  v_row_lab_links integer := 0;
  v_added integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
  v_lab_links_created integer := 0;
  v_processed integer := 0;
begin
  -- 1. Defense-in-depth authorization check (never trust SECURITY DEFINER current_user)
  if not (
    private.is_admin()
    or coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), '') = 'service_role'
    or coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '') = 'service_role'
    or session_user in ('postgres', 'supabase_admin')
  ) then
    raise exception 'Unauthorized: Admin privileges required to import catalog items';
  end if;

  -- 2. Validate payload structure & batch cap
  if jsonb_typeof(payload) = 'array' then
    v_candidates := payload;
  elsif jsonb_typeof(payload->'candidates') = 'array' then
    v_candidates := payload->'candidates';
  else
    raise exception 'Invalid payload: expected an array or an object with a "candidates" array.';
  end if;

  if jsonb_array_length(v_candidates) = 0 then
    raise exception 'Payload contains no candidates to import.';
  end if;

  if jsonb_array_length(v_candidates) > 250 then
    raise exception 'Batch exceeds maximum limit of 250 candidates.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.admin_import_catalog'));

  -- 3. Process every candidate inside a single transaction
  for v_candidate in select * from jsonb_array_elements(v_candidates)
  loop
    v_problem_id := null;
    v_row_lab_links := 0;
    v_parsed_lab_dates := array[]::date[];

    v_action := trim(coalesce(v_candidate->>'action', ''));
    v_title := trim(coalesce(v_candidate->>'title', ''));
    v_url := trim(coalesce(v_candidate->>'url', ''));
    v_platform := trim(coalesce(v_candidate->>'platform', ''));
    v_existing_id_input := trim(coalesce(v_candidate->>'existingProblemId', ''));
    v_lookup_url := coalesce(nullif(trim(coalesce(v_candidate->>'existingProblemUrl', '')), ''), v_url);

    if v_action not in ('new', 'add-lab-date') then
      raise exception 'Candidate "%" has invalid action "%". Only "new" and "add-lab-date" are allowed.',
        coalesce(nullif(v_title, ''), nullif(v_url, ''), 'unknown'), coalesce(nullif(v_action, ''), 'null');
    end if;

    if (v_candidate ? 'labDates') and jsonb_typeof(v_candidate->'labDates') <> 'null' then
      if jsonb_typeof(v_candidate->'labDates') <> 'array' then
        raise exception 'Import failed: labDates must be an array for candidate "%".',
          coalesce(nullif(v_title, ''), nullif(v_url, ''), 'unknown');
      end if;
      if jsonb_array_length(v_candidate->'labDates') > 50 then
        raise exception 'Import failed: labDates exceeds maximum of 50 entries.';
      end if;

      for v_lab_elem in select * from jsonb_array_elements_text(v_candidate->'labDates')
      loop
        v_lab_raw := trim(coalesce(v_lab_elem, ''));
        if v_lab_raw <> '' then
          v_lab_date := private.parse_lab_date(v_lab_raw);
          if v_lab_date is null then
            raise exception 'Import failed: Invalid lab date "%" for candidate "%".',
              v_lab_raw, coalesce(nullif(v_title, ''), nullif(v_url, ''), 'unknown');
          end if;
          if not (v_lab_date = any(v_parsed_lab_dates)) then
            v_parsed_lab_dates := array_append(v_parsed_lab_dates, v_lab_date);
          end if;
        end if;
      end loop;
    end if;

    if v_existing_id_input ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      select id into v_problem_id
      from public.problems
      where id = v_existing_id_input::uuid
      limit 1;
    end if;

    if v_problem_id is null and v_lookup_url <> '' then
      v_canonical_lookup := private.canonical_problem_url(v_lookup_url);
      select id into v_problem_id
      from public.problems
      where lower(trim(url)) = lower(v_lookup_url)
         or (v_canonical_lookup <> '' and private.canonical_problem_url(url) = v_canonical_lookup)
      order by (lower(trim(url)) = lower(v_lookup_url)) desc
      limit 1;
    end if;

    if v_problem_id is null and v_url <> '' and v_url <> v_lookup_url then
      v_canonical_url := private.canonical_problem_url(v_url);
      select id into v_problem_id
      from public.problems
      where lower(trim(url)) = lower(v_url)
         or (v_canonical_url <> '' and private.canonical_problem_url(url) = v_canonical_url)
      order by (lower(trim(url)) = lower(v_url)) desc
      limit 1;
    end if;

    if v_problem_id is null
       and v_title <> ''
       and v_platform <> ''
       and private.normalize_platform(v_platform) <> 'unknown' then
      v_norm_title := private.normalize_problem_title(v_title);
      v_norm_platform := private.normalize_platform(v_platform);
      if v_norm_title <> '' then
        select id into v_problem_id
        from public.problems
        where private.normalize_problem_title(title) = v_norm_title
          and private.normalize_platform(platform) = v_norm_platform
        limit 1;
      end if;
    end if;

    if v_action = 'new' then
      if v_url = '' then
        raise exception 'Import failed: A problem URL is required for "%".', coalesce(nullif(v_title, ''), 'unknown');
      end if;
      if char_length(v_url) > 1000 or not (v_url ~* '^https?://[^\s]+$') then
        raise exception 'Import failed: Invalid HTTP/HTTPS URL "%" for "%".', v_url, coalesce(nullif(v_title, ''), 'unknown');
      end if;
      if v_title = '' or char_length(v_title) > 300 then
        raise exception 'Import failed: A valid problem title (1-300 chars) is required for "%".', v_url;
      end if;
      if v_platform = '' or char_length(v_platform) > 100 then
        raise exception 'Import failed: A valid platform (1-100 chars) is required for problem "%".', v_title;
      end if;

      if v_problem_id is null then
        insert into public.problems (title, url, platform)
        values (v_title, v_url, v_platform)
        returning id into v_problem_id;
        v_added := v_added + 1;

        if (v_candidate ? 'topics') and jsonb_typeof(v_candidate->'topics') = 'array' then
          if jsonb_array_length(v_candidate->'topics') > 20 then
            raise exception 'Import failed: Too many topics for problem "%".', v_title;
          end if;
          for v_topic_elem in select * from jsonb_array_elements_text(v_candidate->'topics')
          loop
            v_topic_name := trim(coalesce(v_topic_elem, ''));
            if char_length(v_topic_name) > 120 then
              raise exception 'Import failed: Topic name exceeds 120 characters.';
            end if;
            if v_topic_name <> '' then
              v_topic_slug := private.slugify(v_topic_name);
              if v_topic_slug <> '' then
                select id into v_topic_id
                from public.topics
                where slug = v_topic_slug or lower(name) = lower(v_topic_name)
                limit 1;

                if v_topic_id is null then
                  insert into public.topics (name, slug)
                  values (v_topic_name, v_topic_slug)
                  on conflict (slug) do update set name = excluded.name
                  returning id into v_topic_id;
                end if;

                insert into public.problem_topics (problem_id, topic_id)
                values (v_problem_id, v_topic_id)
                on conflict (problem_id, topic_id) do nothing;
              end if;
            end if;
          end loop;
        end if;

        if coalesce(array_length(v_parsed_lab_dates, 1), 0) > 0 then
          foreach v_lab_date in array v_parsed_lab_dates
          loop
            v_lab_title := 'Lab: ' || private.format_lab_date(v_lab_date);

            select id into v_lab_id
            from public.labs
            where lab_date = v_lab_date
            limit 1;

            if v_lab_id is null then
              insert into public.labs (lab_date, title)
              values (v_lab_date, v_lab_title)
              on conflict (lab_date) do nothing
              returning id into v_lab_id;

              if v_lab_id is null then
                select id into v_lab_id
                from public.labs
                where lab_date = v_lab_date
                limit 1;
              end if;
            end if;

            insert into public.lab_problems (lab_id, problem_id)
            values (v_lab_id, v_problem_id)
            on conflict (lab_id, problem_id) do nothing;

            get diagnostics v_row_inserted = row_count;
            v_lab_links_created := v_lab_links_created + v_row_inserted;
          end loop;
        end if;
      else
        if coalesce(array_length(v_parsed_lab_dates, 1), 0) > 0 then
          foreach v_lab_date in array v_parsed_lab_dates
          loop
            v_lab_title := 'Lab: ' || private.format_lab_date(v_lab_date);

            select id into v_lab_id
            from public.labs
            where lab_date = v_lab_date
            limit 1;

            if v_lab_id is null then
              insert into public.labs (lab_date, title)
              values (v_lab_date, v_lab_title)
              on conflict (lab_date) do nothing
              returning id into v_lab_id;

              if v_lab_id is null then
                select id into v_lab_id
                from public.labs
                where lab_date = v_lab_date
                limit 1;
              end if;
            end if;

            insert into public.lab_problems (lab_id, problem_id)
            values (v_lab_id, v_problem_id)
            on conflict (lab_id, problem_id) do nothing;

            get diagnostics v_row_inserted = row_count;
            v_row_lab_links := v_row_lab_links + v_row_inserted;
          end loop;

          v_lab_links_created := v_lab_links_created + v_row_lab_links;
          if v_row_lab_links > 0 then
            v_updated := v_updated + 1;
          else
            v_skipped := v_skipped + 1;
          end if;
        else
          v_skipped := v_skipped + 1;
        end if;
      end if;

    elsif v_action = 'add-lab-date' then
      if v_problem_id is null then
        raise exception 'Import failed: Cannot add lab date because problem "%" does not exist in catalog.',
          coalesce(nullif(v_lookup_url, ''), nullif(v_title, ''), 'unknown');
      end if;

      if coalesce(array_length(v_parsed_lab_dates, 1), 0) = 0 then
        raise exception 'Import failed: At least one lab date is required for problem "%".',
          coalesce(nullif(v_title, ''), nullif(v_lookup_url, ''), 'unknown');
      end if;

      foreach v_lab_date in array v_parsed_lab_dates
      loop
        v_lab_title := 'Lab: ' || private.format_lab_date(v_lab_date);

        select id into v_lab_id
        from public.labs
        where lab_date = v_lab_date
        limit 1;

        if v_lab_id is null then
          insert into public.labs (lab_date, title)
          values (v_lab_date, v_lab_title)
          on conflict (lab_date) do nothing
          returning id into v_lab_id;

          if v_lab_id is null then
            select id into v_lab_id
            from public.labs
            where lab_date = v_lab_date
            limit 1;
          end if;
        end if;

        insert into public.lab_problems (lab_id, problem_id)
        values (v_lab_id, v_problem_id)
        on conflict (lab_id, problem_id) do nothing;

        get diagnostics v_row_inserted = row_count;
        v_row_lab_links := v_row_lab_links + v_row_inserted;
      end loop;

      v_lab_links_created := v_lab_links_created + v_row_lab_links;
      if v_row_lab_links > 0 then
        v_updated := v_updated + 1;
      else
        v_skipped := v_skipped + 1;
      end if;
    end if;

    v_processed := v_processed + 1;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'added', v_added,
    'updated', v_updated,
    'skipped', v_skipped,
    'lab_associations_created', v_lab_links_created,
    'processed', v_processed
  );
end;
$$;

revoke all on function public.admin_import_catalog(jsonb) from public, anon, authenticated;
grant execute on function public.admin_import_catalog(jsonb) to service_role;

notify pgrst, 'reload schema';
