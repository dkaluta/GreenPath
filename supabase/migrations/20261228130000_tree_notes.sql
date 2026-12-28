-- Notes on trees: free text that only its writer ever sees
-- (server/routes/notes.ts). In place of the set phrases people left for each
-- other (20261218130000_tree_stories.sql), so nothing here is shown to
-- anyone else, moderated or exported.

create table if not exists public.tree_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The tree's id (its מזעץ, an Open Location Code), as /api/trees has it.
  tree_id text not null check (length(tree_id) between 1 and 100),
  text text not null check (length(text) between 1 and 1000),
  -- What the tree was when the note was written, to name it in the list.
  species text check (length(species) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One note a person a tree, written over when changed. Also the index for
  -- a person's own notes, the only way they are read.
  primary key (user_id, tree_id)
);

-- Only the server (service role) reads it, as every table here.
alter table public.tree_notes enable row level security;
