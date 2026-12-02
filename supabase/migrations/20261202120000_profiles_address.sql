-- How the app addresses the person in Hebrew and Arabic, kept with their
-- profile once they pick it in the app menu: "plural" (what the app uses
-- while this is null), "feminine" or "masculine". A reading preference,
-- never shown to anyone else. The same values as ADDRESSES in
-- shared/schemas/profile.ts; change both together.
--
-- GET /api/me reads this column since "Address the reader as plural,
-- feminine or masculine", which shipped without this migration.

alter table public.profiles
  add column if not exists address text
    check (address in ('plural', 'feminine', 'masculine'));
