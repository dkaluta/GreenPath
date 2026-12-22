-- Fixes from Supabase's security and performance advisors (22 Dec 2026).
-- Nothing here changes what the app reads, writes or returns.
--
-- 1. The three leaderboard functions run with a fixed, empty search_path,
--    so a schema someone adds later can never change which tables they
--    read. Every name in them is already written as public.<name>, and
--    built-ins come from pg_catalog, which Postgres always searches.
--    create or replace in a later migration keeps this setting only if it
--    repeats "set search_path = ''", so the next redefinition of these
--    functions must say it too.
--
-- 2. An index for each foreign key the advisor found without one, so that
--    deleting a user (or a tree report a duplicate points at) does not scan
--    the whole table to find the rows it cascades to or clears.

alter function public.leaderboard_events(timestamptz)
  set search_path = '';
alter function public.leaderboard(timestamptz, text, uuid, int)
  set search_path = '';
alter function public.leaderboard_city(uuid, timestamptz, text)
  set search_path = '';

create index if not exists tree_story_helpful_user_id_idx
  on public.tree_story_helpful (user_id);
create index if not exists tree_story_reports_user_id_idx
  on public.tree_story_reports (user_id);
create index if not exists reviewers_added_by_idx
  on public.reviewers (added_by);
create index if not exists reviewer_requests_decided_by_idx
  on public.reviewer_requests (decided_by);
create index if not exists tree_contributions_duplicate_of_idx
  on public.tree_contributions (duplicate_of);
