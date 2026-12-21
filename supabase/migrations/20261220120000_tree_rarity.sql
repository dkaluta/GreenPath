-- Rare trees: the mark the tree tiles carry on the few trees worth a
-- detour (shared/rarity.ts, scripts/country/rarity.ts). A check or a
-- report of a rare tree keeps its mark, so the person's collection can
-- show it with a badge. The server reads it from the tiles when the row is
-- saved, never from the request; a later build of the tiles does not
-- rewrite what was found.

alter table public.tree_verifications
  add column if not exists rarity text
    check (rarity is null or rarity in ('heritage', 'species', 'city', 'giant'));

alter table public.tree_contributions
  add column if not exists rarity text
    check (rarity is null or rarity in ('heritage', 'species', 'city', 'giant'));
