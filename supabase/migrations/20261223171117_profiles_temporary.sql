-- Temporary accounts: someone who has not signed up yet gets a Supabase
-- anonymous user and a generated username, as everyone does
-- (client/lib/auth.tsx). They can save the account later with an email and
-- a passkey; until then the profile is marked temporary.
--
-- A temporary account that has not opened the app for 30 days leaves its
-- username free to use. Nothing happens to it on its own: only when the
-- generator picks that same name for someone else does the old account get
-- a new generated name, and the name goes to the new person. If nobody asks
-- for it, the name stays (server/lib/profiles.ts).

alter table public.profiles
  add column if not exists temporary boolean not null default false,
  -- When the person last opened the app (GET /api/me).
  add column if not exists seen_at timestamptz not null default now();
