-- The photos taken to check a tree: where the phone was (the geotag), and
-- what image recognition said the tree is. One row per photo, written by
-- POST /api/identify (server/routes/identify.ts) before the person answers.
--
-- A geotag says where someone stood and when, so it stays here: no export
-- and no API response to anyone else carries it.
--
-- Recognition of these photos is off until this table is there, since the
-- rows are also what caps how many photos a person can have recognized a day.

create table if not exists public.tree_photos (
  -- The path inside the Storage bucket, from POST /api/uploads.
  photo_path text primary key check (length(photo_path) <= 200),
  user_id uuid not null references auth.users (id) on delete cascade,

  -- Where the phone was at the shutter, and how sure it was, in metres.
  -- Null when the person did not share their location.
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  accuracy_m real check (accuracy_m >= 0),

  -- The tree the app asked about, and the one the photo was matched to.
  asked_tree_id text check (length(asked_tree_id) between 1 and 100),
  tree_id text check (length(tree_id) between 1 and 100),

  ai_status text not null default 'queued'
    check (ai_status in ('queued', 'done', 'failed', 'skipped')),
  ai_is_tree boolean,
  ai_species text check (length(ai_species) <= 200),
  ai_species_he text check (length(ai_species_he) <= 200),
  ai_confidence real check (ai_confidence between 0 and 1),
  -- Every species it could be, likeliest first, up to three (the first is
  -- the one above): [{ "species", "species_he", "confidence" }]. The person
  -- is asked about each in turn.
  ai_candidates jsonb not null default '[]'
    check (jsonb_typeof(ai_candidates) = 'array'),
  ai_model text,

  created_at timestamptz not null default now(),

  constraint tree_photos_geotag_together
    check ((lat is null) = (lng is null) and (lat is null) = (accuracy_m is null))
);

-- How many a person sent today, and deleting an account.
create index if not exists tree_photos_user_id_created_at_idx
  on public.tree_photos (user_id, created_at desc);

-- Only the server (service role) reads it, as every table here.
alter table public.tree_photos enable row level security;
