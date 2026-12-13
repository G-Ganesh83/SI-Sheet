REVOKE EXECUTE ON FUNCTION public.admin_edit_problem(jsonb), public.admin_import_catalog(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_edit_problem(jsonb), public.admin_import_catalog(jsonb) TO service_role;
REVOKE EXECUTE ON FUNCTION public.handle_profile_updated_at(), public.handle_updated_at(), public.prevent_role_escalation() FROM PUBLIC, anon, authenticated;
ALTER FUNCTION private.parse_lab_date(text) SET search_path TO '';
ALTER FUNCTION private.format_lab_date(date) SET search_path TO '';
ALTER FUNCTION private.slugify(text) SET search_path TO '';
DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('admin_edit_problem','admin_import_catalog','handle_profile_updated_at','handle_updated_at','prevent_role_escalation')
      AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE'))
  ) THEN RAISE EXCEPTION 'Unexpected API role execute privilege'; END IF;
  IF NOT has_function_privilege('service_role','public.admin_edit_problem(jsonb)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.admin_import_catalog(jsonb)','EXECUTE')
  THEN RAISE EXCEPTION 'Trusted service execution privilege missing'; END IF;
  IF private.parse_lab_date('21 Sep 2026') IS DISTINCT FROM DATE '2026-09-21'
     OR private.parse_lab_date('2026-09-21') IS DISTINCT FROM DATE '2026-09-21'
     OR private.format_lab_date(DATE '2026-09-21') IS DISTINCT FROM '21 Sep 2026'
     OR private.slugify('arrays & strings') IS DISTINCT FROM 'arrays-and-strings'
     OR private.slugify('Arrays & Strings') IS DISTINCT FROM 'rrays-and-trings'
  THEN RAISE EXCEPTION 'Catalog helper regression'; END IF;
END
$verify$;
