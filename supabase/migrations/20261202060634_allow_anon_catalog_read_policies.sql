-- ==============================================================================
-- SI Sheet - Synchronized Remote Migration: Anonymous Catalog Read Policies
-- Migration: 20261202060634_allow_anon_catalog_read_policies.sql
--
-- Synchronized from production Supabase migration history (version 20261202060634).
-- Grants explicit SELECT RLS policies to `anon` on shared catalog tables so
-- logged-out visitors can read the live catalog while keeping user_progress,
-- profiles, footer_clicks, and admin write operations strictly protected.
-- ==============================================================================

drop policy if exists "Anonymous visitors can select problems" on public.problems;
create policy "Anonymous visitors can select problems"
  on public.problems
  for select
  to anon
  using (true);

drop policy if exists "Anonymous visitors can select topics" on public.topics;
create policy "Anonymous visitors can select topics"
  on public.topics
  for select
  to anon
  using (true);

drop policy if exists "Anonymous visitors can select problem_topics" on public.problem_topics;
create policy "Anonymous visitors can select problem_topics"
  on public.problem_topics
  for select
  to anon
  using (true);

drop policy if exists "Anonymous visitors can select labs" on public.labs;
create policy "Anonymous visitors can select labs"
  on public.labs
  for select
  to anon
  using (true);

drop policy if exists "Anonymous visitors can select lab_problems" on public.lab_problems;
create policy "Anonymous visitors can select lab_problems"
  on public.lab_problems
  for select
  to anon
  using (true);
