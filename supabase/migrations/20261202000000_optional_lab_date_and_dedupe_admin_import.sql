-- ==============================================================================
-- SI Sheet - Migration: Optional Lab Date & Deduplicated Admin Catalog Import
-- File: 20261202000000_optional_lab_date_and_dedupe_admin_import.sql
--
-- Extends public.admin_import_catalog(jsonb) to:
--   1. Allow importing problems into public.problems with no lab_dates / lab_problems.
--   2. Deduplicate via UUID, exact/canonical URL, and normalized (title, platform)
--      without overwriting existing problem details or altering existing lab links.
--   3. Handle mixed and bulk intra-batch imports safely inside one transaction.
--   4. Return detailed counts: added, updated, skipped, lab_associations_created, processed.
-- ==============================================================================

-- Helper 1: Canonical problem URL key for duplicate detection
create or replace function private.canonical_problem_url(p_url text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_url text := lower(trim(coalesce(p_url, '')));
  v_no_scheme text;
  v_host text;
  v_rest text;
  v_path text;
  v_query text;
  v_leetcode_match text[];
  v_si_match text[];
begin
  if v_url = '' then
    return '';
  end if;

  -- Strip fragment (#...)
  v_url := split_part(v_url, '#', 1);

  -- Strip http:// or https:// and optional www.
  v_no_scheme := regexp_replace(v_url, '^https?://(www\.)?', '');

  -- Separate host from path/query
  if position('/' in v_no_scheme) > 0 then
    v_host := split_part(v_no_scheme, '/', 1);
    v_rest := substring(v_no_scheme from position('/' in v_no_scheme));
  else
    v_host := v_no_scheme;
    v_rest := '';
  end if;

  -- Separate path from query string
  if position('?' in v_rest) > 0 then
    v_path := split_part(v_rest, '?', 1);
    v_query := substring(v_rest from position('?' in v_rest) + 1);
  else
    v_path := v_rest;
    v_query := '';
  end if;

  -- Canonicalize LeetCode problem URLs (/problems/<slug>/...)
  if v_host in ('leetcode.com', 'leetcode.cn') then
    v_leetcode_match := regexp_match(v_path, '^/problems/([^/]+)');
    if v_leetcode_match is not null then
      return v_host || '/problems/' || v_leetcode_match[1];
    end if;
  end if;

  -- Canonicalize Smart Interviews URLs (strip query params, sub-paths, and trailing slashes)
  if v_host = 'smartinterviews.in' or v_host like '%.smartinterviews.in' then
    v_si_match := regexp_match(v_path, '^(/contests/[^/]+/problems/[^/]+)');
    if v_si_match is not null then
      return v_host || v_si_match[1];
    end if;
    v_si_match := regexp_match(v_path, '^(/problems/[^/]+)');
    if v_si_match is not null then
      return v_host || v_si_match[1];
    end if;
    return v_host || regexp_replace(v_path, '/+$', '');
  end if;

  -- Strip tracking query parameters while keeping functional ones
  if v_query <> '' then
    v_query := (
      select string_agg(param, '&')
      from unnest(string_to_array(v_query, '&')) as param
      where param <> ''
        and param !~ '^(utm_|itm_|fbclid=|gclid=|yclid=)'
    );
  end if;

  -- Strip trailing slashes
  v_path := regexp_replace(v_path, '/+$', '');

  if v_query is not null and v_query <> '' then
    return v_host || v_path || '?' || v_query;
  end if;

  return v_host || v_path;
end;
$$;

-- Helper 2: Normalized problem title for fallback duplicate detection
create or replace function private.normalize_problem_title(p_title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(lower(coalesce(p_title, '')), '[^a-z0-9]+', ' ', 'g'));
$$;

-- Helper 3: Normalized platform key
create or replace function private.normalize_platform(p_platform text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when regexp_replace(lower(trim(coalesce(p_platform, ''))), '[^a-z0-9]+', '', 'g') in ('smartinterviews', 'hivesmartinterviews') then 'smartinterviews'
    when regexp_replace(lower(trim(coalesce(p_platform, ''))), '[^a-z0-9]+', '', 'g') in ('gfg', 'geeksforgeeks', 'practicegeeksforgeeks') then 'geeksforgeeks'
    when regexp_replace(lower(trim(coalesce(p_platform, ''))), '[^a-z0-9]+', '', 'g') = '' then 'unknown'
    else regexp_replace(lower(trim(coalesce(p_platform, ''))), '[^a-z0-9]+', '', 'g')
  end;
$$;

-- ==============================================================================
-- Updated Transactional Import Function
-- ==============================================================================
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
  -- 1. Authorization check: must be admin or service_role
  if not (
    private.is_admin()
    or current_user in ('service_role', 'postgres', 'supabase_admin')
    or session_user in ('service_role', 'postgres', 'supabase_admin')
  ) then
    raise exception 'Unauthorized: Admin privileges required to import catalog items';
  end if;

  -- 2. Validate payload structure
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

  -- Serialize concurrent admin_import_catalog calls for safe cross-request deduplication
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

    -- Parse and validate optional labDates (if provided)
    if (v_candidate ? 'labDates') and jsonb_typeof(v_candidate->'labDates') <> 'null' then
      if jsonb_typeof(v_candidate->'labDates') <> 'array' then
        raise exception 'Import failed: labDates must be an array for candidate "%".',
          coalesce(nullif(v_title, ''), nullif(v_url, ''), 'unknown');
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

    -- Deduplication lookup order:
    --   (1) Existing problem UUID (if passed)
    --   (2) Exact or canonical URL match
    --   (3) Normalized (title, platform) match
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
      -- Validate required problem metadata (labDates is optional)
      if v_url = '' then
        raise exception 'Import failed: A problem URL is required for "%".', coalesce(nullif(v_title, ''), 'unknown');
      end if;
      if not (v_url ~* '^https?://[^\s]+$') then
        raise exception 'Import failed: Invalid HTTP/HTTPS URL "%" for "%".', v_url, coalesce(nullif(v_title, ''), 'unknown');
      end if;
      if v_title = '' then
        raise exception 'Import failed: A problem title is required for "%".', v_url;
      end if;
      if v_platform = '' then
        raise exception 'Import failed: A platform is required for problem "%".', v_title;
      end if;

      if v_problem_id is null then
        -- Insert brand-new problem
        insert into public.problems (title, url, platform)
        values (v_title, v_url, v_platform)
        returning id into v_problem_id;
        v_added := v_added + 1;

        -- Upsert topics & link for the new problem
        if (v_candidate ? 'topics') and jsonb_typeof(v_candidate->'topics') = 'array' then
          for v_topic_elem in select * from jsonb_array_elements_text(v_candidate->'topics')
          loop
            v_topic_name := trim(coalesce(v_topic_elem, ''));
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

        -- Associate optional lab dates if provided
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
        -- Existing problem (or duplicate in same batch):
        -- Reuse existing record without overwriting its metadata or existing associations.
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

-- Re-assert execution permissions
revoke all on function public.admin_import_catalog(jsonb) from public;
revoke all on function public.admin_import_catalog(jsonb) from anon;
grant execute on function public.admin_import_catalog(jsonb) to authenticated;
grant execute on function public.admin_import_catalog(jsonb) to service_role;

-- Reload PostgREST schema cache
notify pgrst, 'reload schema';
