-- The points system (docs/13-points.markdown): one row for every time
-- somebody earned points, written by the server (server/lib/points.ts).
-- A person's points are the sum of their rows.
--
-- Each row points at the check, report, contribution or walk it was earned
-- with, and goes when that goes: deleting a photo, or an account, takes its
-- points along.

create table if not exists public.point_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,

  -- check: a tree checked. new_tree, no_tree, no_shade: a report that
  -- somebody else can confirm. confirmed: the rest of its points, once they
  -- did. walk: a finished walk. carried: see the end of this file.
  kind text not null check (kind in (
    'check', 'new_tree', 'no_tree', 'no_shade', 'confirmed', 'walk', 'carried'
  )),
  points integer not null check (points between 0 and 10000),
  -- What the points are made of: [{"key": "check", "points": 10}, ...].
  parts jsonb not null default '[]'::jsonb check (jsonb_typeof(parts) = 'array'),
  -- A rare tree: the parts count twice.
  rare boolean not null default false,

  -- The tree, and where it stands, to find who else was there.
  tree_id text check (tree_id is null or length(tree_id) between 1 and 100),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),

  verification_id uuid references public.tree_verifications (id) on delete cascade,
  contribution_id uuid references public.tree_contributions (id) on delete cascade,
  report_id uuid references public.tree_reports (id) on delete cascade,
  walk_id uuid references public.walks (id) on delete cascade,

  created_at timestamptz not null default now(),

  -- The same thing never earns twice.
  constraint point_events_once unique nulls not distinct
    (user_id, kind, verification_id, contribution_id, report_id, walk_id)
);

create index if not exists point_events_user_id_created_at_idx
  on public.point_events (user_id, created_at desc);
create index if not exists point_events_tree_id_idx
  on public.point_events (tree_id) where tree_id is not null;
create index if not exists point_events_kind_lat_lng_idx
  on public.point_events (kind, lat, lng);

-- For "on delete cascade".
create index if not exists point_events_verification_id_idx
  on public.point_events (verification_id) where verification_id is not null;
create index if not exists point_events_contribution_id_idx
  on public.point_events (contribution_id) where contribution_id is not null;
create index if not exists point_events_report_id_idx
  on public.point_events (report_id) where report_id is not null;
create index if not exists point_events_walk_id_idx
  on public.point_events (walk_id) where walk_id is not null;

-- Only the server (service role) reads it, as every table here.
alter table public.point_events enable row level security;

-- Somebody's points, added up by the database.
create or replace function public.points_total(p_user uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(points), 0)::integer
  from public.point_events
  where user_id = p_user
$$;
revoke execute on function public.points_total(uuid) from public, anon, authenticated;
grant execute on function public.points_total(uuid) to service_role;

-- What people earned before this: ten points for each different tree,
-- twenty for a rare one, exactly as the app has shown it until now.
with acts as (
  select user_id, coalesce(tree_id, 'row:' || id::text) as tree_key, tree_id,
         id as verification_id, null::uuid as contribution_id,
         case answer when 'no_tree' then 'no_tree' else 'check' end as kind,
         lat, lng, rarity, created_at
  from public.tree_verifications
  union all
  select user_id, coalesce(tree_id, 'row:' || id::text), tree_id,
         null::uuid, id,
         case kind when 'new' then 'new_tree' else 'check' end,
         lat, lng, rarity, created_at
  from public.tree_contributions
  where status <> 'rejected'
), ranked as (
  select *,
         bool_or(rarity is not null) over (partition by user_id, tree_key) as rare,
         row_number() over (partition by user_id, tree_key order by created_at) as n
  from acts
)
insert into public.point_events
  (user_id, kind, points, parts, rare, tree_id, lat, lng,
   verification_id, contribution_id, created_at)
select user_id, kind, case when rare then 20 else 10 end,
       jsonb_build_array(jsonb_build_object('key', kind, 'points', 10)),
       rare, tree_id, lat, lng, verification_id, contribution_id, created_at
from ranked
where n = 1
on conflict do nothing;

-- The stages used to count trees (5, 15, 40, 100) and now count points
-- (50, 200, 500, 1200). Nobody drops a stage: whoever would, gets the
-- difference, once.
with trees as (
  select user_id, count(*) as n from (
    select user_id from public.tree_verifications where answer <> 'no_tree'
    union all
    select user_id from public.tree_contributions where status <> 'rejected'
  ) every_tree
  group by user_id
), owed as (
  select user_id,
         case when n >= 100 then 1200 when n >= 40 then 500
              when n >= 15 then 200 when n >= 5 then 50 else 0 end
           - public.points_total(user_id) as points
  from trees
)
insert into public.point_events (user_id, kind, points)
select user_id, 'carried', points from owed where points > 0
on conflict do nothing;
