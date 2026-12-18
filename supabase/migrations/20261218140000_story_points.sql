-- Tree stories earn their writers a small point on the leaderboard: one for
-- each person who marks the note helpful, up to three a note
-- (STORY_POINTS_MAX in shared/schemas/story.ts). Redefines the two board
-- functions of 20261201130000_leaderboard.sql with that one change; a
-- story's points do not count as a tree.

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
    and (p_since is null or c.created_at >= p_since)
  union all
  -- A story marked helpful: a point a mark, at most 3 a note, counted when
  -- the marks were made.
  select s.user_id,
         's:' || s.id::text,
         least(count(*), 3)::int,
         s.city
  from public.tree_stories s
  join public.tree_story_helpful h on h.story_id = s.id
  where s.hidden_at is null
    and (p_since is null or h.created_at >= p_since)
  group by s.id, s.user_id, s.city;
$$;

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
    select t.user_id,
           sum(t.points)::bigint as points,
           -- A story is not a tree: its points count, its key does not.
           (count(*) filter (where t.tree_key not like 's:%'))::bigint as trees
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
