-- Who made each passkey (Apple Passwords, Google Password Manager,
-- 1Password...), so the settings can show it with its icon. See
-- docs/03-passkeys.markdown, "The passkey list".
--
-- Supabase Auth keeps the passkeys themselves; its passkey list has no
-- AAGUID, so the browser reads it from the new passkey's authenticator data
-- and the server keeps it here, next to Supabase's id for the passkey. The
-- server turns it into a name and an icon (server/lib/passkeyProviders.ts).
--
-- An AAGUID is the authenticator's model, the same on every iPhone, so it
-- says nothing about the person. Passkeys made before this table have no
-- row: they get the plain key icon.

create table if not exists public.passkey_providers (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Supabase's id for the passkey (supabase.auth.passkey.list()).
  passkey_id uuid not null,
  aaguid uuid not null,
  created_at timestamptz not null default now(),
  -- Keyed by the person too, so nobody can write a row for another's passkey.
  primary key (user_id, passkey_id)
);

-- Row Level Security on, with no policies: only the server (secret key) can
-- read or write. Same rule as every other table; see the events migration.
alter table public.passkey_providers enable row level security;
