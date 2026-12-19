-- The licence a tree report's photo was sent under. The app asks for it
-- since "Tree photos: shared under CC BY 4.0" (PHOTO_LICENCE in
-- shared/schemas/contribution.ts): server/routes/contributions.ts writes
-- it, server/routes/photos.ts serves only photos that have it, and
-- server/lib/treeExport.ts exports a photo only with it. That change added
-- no migration, so this adds the column the code already reads and writes.
--
-- Null means the sender gave no licence: the photo stays private.
-- tree_contribution_photos.photo_licence (20261218120000) has the same check.

alter table public.tree_contributions
  add column if not exists photo_licence text
    check (photo_licence is null or photo_licence = 'CC-BY-4.0');
