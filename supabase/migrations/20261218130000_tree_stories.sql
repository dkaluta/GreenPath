-- Tree stories (mid-course review): a short note about a tree, built from
-- set phrases, never free text (shared/schemas/story.ts). Only the keys are
-- stored, so every reader sees the note in their own language. Shown with
-- the writer's generated username and nothing else about them
-- (server/routes/stories.ts).

create table if not exists public.tree_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The tree's id (its מזעץ, an Open Location Code), as /api/trees has it.
  tree_id text not null check (length(tree_id) between 1 and 100),
  -- Where the tree stands, for the small mark on the map.
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  -- The city it is in, for the city leaderboard (as tree_contributions).
  city text,
  -- A key of STORY_TEMPLATES, and each blank's word key. The server
  -- checks them against the lists; these checks only keep them small.
  template text not null check (length(template) between 1 and 40),
  words jsonb not null check (jsonb_typeof(words) = 'object'),
  created_at timestamptz not null default now(),
  -- Set once enough people report it; a hidden note is never shown.
  hidden_at timestamptz,
  -- One note per person per tree (STORIES_PER_PERSON).
  unique (tree_id, user_id)
);

create index if not exists tree_stories_tree_id_idx
  on public.tree_stories (tree_id);
create index if not exists tree_stories_user_id_created_at_idx
  on public.tree_stories (user_id, created_at desc);
create index if not exists tree_stories_lat_lng_idx
  on public.tree_stories (lat, lng)
  where hidden_at is null;

-- "Helpful": one mark per person per note. Each earns the writer a small
-- leaderboard point (20261218140000_story_points.sql).
create table if not exists public.tree_story_helpful (
  story_id uuid not null references public.tree_stories (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

create index if not exists tree_story_helpful_created_at_idx
  on public.tree_story_helpful (created_at);

create table if not exists public.tree_story_reports (
  story_id uuid not null references public.tree_stories (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('wrong', 'gone', 'other')),
  created_at timestamptz not null default now(),
  -- One report per person per note.
  primary key (story_id, user_id)
);

-- Only the server (service role) reads them, as every table here.
alter table public.tree_stories enable row level security;
alter table public.tree_story_helpful enable row level security;
alter table public.tree_story_reports enable row level security;
