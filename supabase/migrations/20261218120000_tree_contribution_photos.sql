-- More photos of a tree someone already reported: another angle, the
-- leaves, the bark. Each one is taken there and then with the app's camera,
-- like the report's own photo, and belongs to that report
-- (tree_contributions). Recognition then looks at all of them together, to
-- be surer of the species. See docs/08-tree-contributions.markdown.
--
-- Anyone signed in may add one, the reporter included; the server
-- (server/routes/contributions.ts) checks the geotag, the age of the photo,
-- and how many a report and a person may add (MAX_EXTRA_PHOTOS and
-- MAX_EXTRA_PHOTOS_EACH in shared/schemas/contribution.ts).

create table if not exists public.tree_contribution_photos (
  id uuid primary key default gen_random_uuid(),

  contribution_id uuid not null
    references public.tree_contributions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,

  -- As in tree_contributions: the photo and its geotag, read at the shutter.
  photo_path text not null unique,
  photo_lat double precision not null check (photo_lat between -90 and 90),
  photo_lng double precision not null check (photo_lng between -180 and 180),
  photo_accuracy_m real not null check (photo_accuracy_m >= 0),
  captured_at timestamptz not null,
  -- The licence its sender gave it, as tree_contributions.photo_licence.
  photo_licence text check (photo_licence is null or photo_licence = 'CC-BY-4.0'),

  created_at timestamptz not null default now()
);

create index if not exists tree_contribution_photos_contribution_idx
  on public.tree_contribution_photos (contribution_id, created_at);

create index if not exists tree_contribution_photos_user_idx
  on public.tree_contribution_photos (user_id, created_at desc);

-- Finding reports near a point, to offer "add another angle". The new-tree
-- index in 20261201120000_tree_contributions.sql covers new trees only.
create index if not exists tree_contributions_lat_lng_idx
  on public.tree_contributions (lat, lng)
  where status <> 'rejected';

-- RLS on, no policies: all access goes through the server.
alter table public.tree_contribution_photos enable row level security;
