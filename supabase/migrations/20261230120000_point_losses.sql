-- Points that were taken off, so a person can see where they went
-- (docs/13-points.markdown). Points live in point_events and go with the
-- check or report they were earned with; this keeps only how many, why and
-- when. Not which tree or photo: whoever deleted a photo deleted that.
--
-- Not part of anybody's sum: points_total() adds up point_events alone.

create table if not exists public.point_losses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  points integer not null check (points between 1 and 100000),
  -- photo_deleted: they deleted the photo. not_approved: a reviewer turned
  -- the report down. tree_found: they said no tree, and somebody then
  -- photographed it.
  reason text not null check (reason in (
    'photo_deleted', 'not_approved', 'tree_found'
  )),
  created_at timestamptz not null default now()
);

create index if not exists point_losses_user_id_created_at_idx
  on public.point_losses (user_id, created_at desc);

-- Only the server (service role) reads it, as every table here.
alter table public.point_losses enable row level security;
