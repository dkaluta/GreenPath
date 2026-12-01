-- Trees people photograph and report from the map ("דיווח על עץ").
--
-- Each row is one photo of one tree, taken there and then with the app's
-- camera (never picked from the gallery), with where and when it was taken,
-- where the tree stands, and what the person added. It always waits for
-- review: nothing here changes the יע"ד data or the `trees` table. See
-- docs/08-tree-contributions.markdown.
--
--   confirm: an existing יע"ד tree, as the dataset describes it.
--   update:  an existing יע"ד tree, with something different (species,
--            condition, a note).
--   new:     a tree the dataset does not have.
--
-- The photo is uploaded first through POST /api/uploads, into the same
-- private bucket as every other photo (20260921130000_storage.sql); this
-- table keeps its path.

create table if not exists public.tree_contributions (
  id uuid primary key default gen_random_uuid(),

  user_id uuid not null references auth.users (id) on delete cascade,

  kind text not null check (kind in ('confirm', 'update', 'new')),

  -- The יע"ד tree for confirm and update; none for a new tree. Text with no
  -- foreign key, as in 20261125140000_tree_reports.sql.
  tree_id text check (tree_id is null or length(tree_id) between 1 and 100),
  -- What the dataset said that tree was when it was reported, as its
  -- scientific name (or genus), as in tree_verifications.species: the
  -- collection counts confirmed trees under it, and a later fix to the
  -- dataset does not rewrite history.
  dataset_species text
    check (dataset_species is null or length(dataset_species) <= 200),

  -- Where the tree stands: the photo's location, or where the person moved
  -- the pin to (the server allows a few tens of metres).
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),

  -- The geotag: where the phone was, how sure it was, and when the photo
  -- was taken, all read at the moment of the shutter.
  photo_path text not null,
  photo_lat double precision not null check (photo_lat between -90 and 90),
  photo_lng double precision not null check (photo_lng between -180 and 180),
  photo_accuracy_m real not null check (photo_accuracy_m >= 0),
  captured_at timestamptz not null,

  -- What the person added. All optional.
  species text check (species is null or length(species) between 1 and 200),
  condition text
    check (condition is null or condition in ('healthy', 'stressed', 'damaged', 'dead')),
  comment text check (comment is null or length(comment) between 1 and 1000),

  -- Every row starts as pending verification.
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  -- A new tree someone else reported first, a few metres away: the server
  -- links it here so a reviewer sees them together, and only one of them
  -- becomes a tree.
  duplicate_of uuid references public.tree_contributions (id) on delete set null,
  reviewed_at timestamptz,
  -- Who decided: a person's id, or the name of an automated reviewer.
  reviewed_by text check (reviewed_by is null or length(reviewed_by) <= 200),
  review_note text check (review_note is null or length(review_note) <= 1000),

  -- What image recognition made of the photo (server/lib/treeRecognition.ts).
  -- A hint for the reviewer, never a decision on its own.
  ai_status text not null default 'skipped'
    check (ai_status in ('queued', 'done', 'failed', 'skipped')),
  ai_is_tree boolean,
  -- Scientific name, as the dataset's species are matched by.
  ai_species text check (ai_species is null or length(ai_species) <= 200),
  ai_confidence real check (ai_confidence is null or ai_confidence between 0 and 1),
  -- For confirm and update: does the photo look like the יע"ד species?
  ai_matches_dataset text
    check (ai_matches_dataset is null or ai_matches_dataset in ('yes', 'no', 'unsure')),
  ai_condition text
    check (ai_condition is null or ai_condition in ('healthy', 'stressed', 'damaged', 'dead')),
  ai_notes text check (ai_notes is null or length(ai_notes) <= 2000),
  ai_model text check (ai_model is null or length(ai_model) <= 100),
  ai_at timestamptz,

  created_at timestamptz not null default now(),

  constraint tree_contributions_tree_matches_kind
    check ((kind = 'new') = (tree_id is null)),
  constraint tree_contributions_reviewed_when_decided
    check ((status = 'pending') = (reviewed_at is null))
);

-- The review queue: pending first, oldest first.
create index if not exists tree_contributions_status_created_at_idx
  on public.tree_contributions (status, created_at);

-- Finding new trees already reported near a point, to link duplicates.
create index if not exists tree_contributions_new_lat_lng_idx
  on public.tree_contributions (lat, lng)
  where kind = 'new' and status <> 'rejected';

create index if not exists tree_contributions_tree_id_idx
  on public.tree_contributions (tree_id)
  where tree_id is not null;

create index if not exists tree_contributions_user_id_created_at_idx
  on public.tree_contributions (user_id, created_at desc);

-- RLS on, no policies: all access goes through the server. See
-- 20260921120000_events.sql and docs/02-supabase-setup.markdown.
alter table public.tree_contributions enable row level security;
