-- The leaderboard: who checked and reported the most trees this week, this
-- month and ever, in the whole country or in one city. See "Leaderboard" in
-- docs/08-tree-contributions.markdown for the rules, and
-- server/routes/leaderboard.ts for the API that calls these functions.
--
-- Points, per person, per tree (so the same tree twice counts once, at its
-- best):
--
--   a tree check (tree_verifications)              1
--   a tree report waiting for review               1
--   a tree report a reviewer approved              3
--   a tree report a reviewer rejected              0 (left out)
--
-- Only the pseudonymous username from `profiles` ever leaves the database:
-- the functions return no user ids, and the caller's own row is marked with
-- `is_me` instead.

-- Which city a check or report was made in: the id from shared/cities.ts,
-- matched by the server from the row's lat/lng against the city boundaries
-- in server/data/cities.json when the row is saved. Null outside every city
-- (and for rows saved before this migration): those count on the national
-- board only.
alter table public.tree_verifications
  add column if not exists city text
    check (city is null or length(city) between 1 and 50);
alter table public.tree_contributions
  add column if not exists city text
    check (city is null or length(city) between 1 and 50);

-- The week's and month's rows, without reading every row ever.
create index if not exists tree_verifications_created_at_idx
  on public.tree_verifications (created_at);
create index if not exists tree_contributions_created_at_idx
  on public.tree_contributions (created_at)
  where status <> 'rejected';

-- Every counted check and report since `p_since` (null: ever), one row each,
-- with its points and the tree it was about. A tree is its יע"ד id when it
-- has one (so a check and a report of the same tree are the same tree), the
-- report itself for a new tree, and the spot to a metre for a check with no
-- id.
create or replace function public.leaderboard_events(p_since timestamptz)
returns table (user_id uuid, tree_key text, points int, city text)
language sql
stable
as $$
  select v.user_id,
         coalesce(
           't:' || v.tree_id,
           'p:' || round(v.lat::numeric, 5) || ',' || round(v.lng::numeric, 5)
         ),
         1,
         v.city
  from public.tree_verifications v
  where p_since is null or v.created_at >= p_since
  union all
  select c.user_id,
         coalesce('t:' || c.tree_id, 'c:' || c.id::text),
         case c.status when 'approved' then 3 else 1 end,
         c.city
  from public.tree_contributions c
  where c.status <> 'rejected'
    and (p_since is null or c.created_at >= p_since);
$$;

-- The board: the first `p_limit` places, plus the caller's own row when it
-- is further down. `p_city` null is the national board. Ties share a place.
create or replace function public.leaderboard(
  p_since timestamptz,
  p_city text,
  p_user uuid,
  p_limit int default 50
)
returns table (place bigint, username text, points bigint, trees bigint, is_me boolean)
language sql
stable
as $$
  with per_tree as (
    select e.user_id, e.tree_key, max(e.points) as points
    from public.leaderboard_events(p_since) e
    where p_city is null or e.city = p_city
    group by e.user_id, e.tree_key
  ),
  scores as (
    select t.user_id, sum(t.points)::bigint as points, count(*)::bigint as trees
    from per_tree t
    group by t.user_id
  ),
  ranked as (
    select rank() over (order by s.points desc) as place,
           row_number() over (order by s.points desc, p.username) as row_no,
           p.username,
           s.points,
           s.trees,
           s.user_id = p_user as is_me
    from scores s
    join public.profiles p on p.id = s.user_id
  )
  select r.place, r.username, r.points, r.trees, r.is_me
  from ranked r
  where r.row_no <= p_limit or r.is_me
  order by r.row_no;
$$;

-- Which city's board the caller would see, and how many people contributed
-- there since `p_since`. The city is `p_city` when given, else the caller's
-- own: the city of most of their points ever. No row when they have none.
create or replace function public.leaderboard_city(
  p_user uuid,
  p_since timestamptz,
  p_city text default null
)
returns table (city text, contributors bigint)
language sql
stable
as $$
  with home as (
    select coalesce(
      p_city,
      (
        select e.city
        from public.leaderboard_events(null) e
        where e.user_id = p_user and e.city is not null
        group by e.city
        order by sum(e.points) desc, e.city
        limit 1
      )
    ) as city
  )
  select h.city,
         (
           select count(distinct e.user_id)
           from public.leaderboard_events(p_since) e
           where e.city = h.city
         )
  from home h
  where h.city is not null;
$$;

-- Server only, like every table (RLS on, no policies): the browser's keys
-- cannot call these.
revoke execute on function public.leaderboard_events(timestamptz)
  from public, anon, authenticated;
revoke execute on function public.leaderboard(timestamptz, text, uuid, int)
  from public, anon, authenticated;
revoke execute on function public.leaderboard_city(uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.leaderboard_events(timestamptz) to service_role;
grant execute on function public.leaderboard(timestamptz, text, uuid, int) to service_role;
grant execute on function public.leaderboard_city(uuid, timestamptz, text) to service_role;
