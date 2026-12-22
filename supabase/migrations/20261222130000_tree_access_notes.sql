-- Access phrases: what the pavement by a tree is like for a stroller, a
-- walker or a wheelchair, from a small fixed set (ACCESS_PHRASES in
-- shared/schemas/access.ts), never free text. Under the same rules as tree
-- stories (20261218130000_tree_stories.sql): only the key is stored, it is
-- written standing by the tree, one per person per tree, and it is shown
-- with no sign of who said it, only how many people did
-- (server/routes/access.ts). Step-free routes show them as warnings, and
-- use one for route choice once enough people say the same phrase
-- (server/lib/routing/access.ts).

create table if not exists public.tree_access_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The tree's id (its מזעץ, an Open Location Code), as /api/trees has it.
  tree_id text not null check (length(tree_id) between 1 and 100),
  -- Where the tree stands, for the routes that pass it.
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  -- A key of ACCESS_PHRASES. The server checks it against the list; this
  -- check only keeps it small, so a new phrase needs no migration.
  phrase text not null check (length(phrase) between 1 and 40),
  -- When the person last said it: saying it again keeps it from fading.
  created_at timestamptz not null default now(),
  -- One phrase per person per tree (ACCESS_PER_PERSON).
  unique (tree_id, user_id)
);

create index if not exists tree_access_notes_tree_id_idx
  on public.tree_access_notes (tree_id);
create index if not exists tree_access_notes_user_id_created_at_idx
  on public.tree_access_notes (user_id, created_at desc);
-- For the trees along a route (a box around it).
create index if not exists tree_access_notes_lat_lng_idx
  on public.tree_access_notes (lat, lng);

-- Only the server (service role) reads it, as every table here.
alter table public.tree_access_notes enable row level security;
