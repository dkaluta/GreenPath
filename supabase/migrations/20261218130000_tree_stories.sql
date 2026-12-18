-- Tree stories (mid-course review): a short note about a tree, shown with
-- its writer's pseudonymous username and nothing else about them
-- (server/routes/stories.ts). Anyone signed in can report a note; three
-- reports hide it until someone at the Hasadna looks.

create table if not exists public.tree_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The tree's id (its מזעץ, an Open Location Code), as /api/trees has it.
  tree_id text not null check (length(tree_id) between 1 and 100),
  -- The same limit as STORY_MAX_LENGTH in shared/schemas/story.ts.
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now(),
  -- Set once enough people report it; a hidden note is never shown.
  hidden_at timestamptz
);

create index if not exists tree_stories_tree_id_created_at_idx
  on public.tree_stories (tree_id, created_at desc);
create index if not exists tree_stories_user_id_created_at_idx
  on public.tree_stories (user_id, created_at desc);

create table if not exists public.tree_story_reports (
  story_id uuid not null references public.tree_stories (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null
    check (reason in ('rude', 'personal', 'spam', 'other')),
  created_at timestamptz not null default now(),
  -- One report per person per note.
  primary key (story_id, user_id)
);

-- Only the server (service role) reads them, as every table here.
alter table public.tree_stories enable row level security;
alter table public.tree_story_reports enable row level security;
