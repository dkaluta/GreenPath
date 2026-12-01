# 8. Reporting trees

People photograph trees from the map ("דיווח על עץ", the tree button above
"my location" on the phone's home screen, `/contribute`), and every report
waits for review before it changes anything. Nothing here writes to the
יער עירוני דיגיטלי data or the `trees` table.

## The flow

1. **Camera.** The live camera only: no gallery and no file picker, so every
   photo is taken there and then. The shutter waits for a location precise to
   50 m, read at the moment the photo is taken (the geotag). Phones only, like
   the rest of `/navigate`.
2. **Place.** The photo uploads in the background (with progress) through
   `POST /api/uploads`, into the private `event-images` bucket. The pin starts
   at the photo's location and can be moved up to 40 m by tapping the map. The
   יע"ד trees within 30 m are listed: pick one, or "a tree that isn't on the
   map".
3. **Details.** For a known tree: "the details are right" (confirm) or
   "something's different" (update). Species (update and new), condition and a
   comment are all optional.
4. **Sent**, as **pending verification**.

Cancel works at every step and stops the upload.

## What the server checks

`POST /api/contributions` (`server/routes/contributions.ts`):

- the photo is the caller's own upload, taken in the last 30 minutes, with a
  geotag precise to 50 m, and the pin within 40 m of it;
- a chosen tree is a real יע"ד tree within 30 m of the pin;
- **duplicates:** the same person cannot report the same tree (or a new tree
  within 4 m) again while it is pending; a new tree within 4 m of one someone
  else reported is saved with `duplicate_of` pointing at the first, so a
  reviewer sees them together and only one becomes a tree;
- `status` is always `pending` and `user_id` comes from the login.

The geotag comes from the phone and can be faked by someone determined. The
checks stop old gallery photos and casual mistakes; review stops the rest.

## Image recognition

`server/lib/treeRecognition.ts` runs after the report is saved (through
`waitUntil`, so it never slows the person down) and fills the `ai_*` columns:
whether it is a tree, the species, how sure, whether it matches the dataset's
species, and the condition. It is a hint for review, never a decision.

No recognizer is configured yet, so reports are saved with
`ai_status = 'skipped'`. To add one, implement `TreeRecognizer` and return it
from `recognizerFor()` when its key is set (a Worker secret, see
[4. Deploy](04-deploy.markdown)).

## Reviewing

There is no review screen yet. Review in the Supabase dashboard (Table
Editor → `tree_contributions`, photos under Storage → `event-images`), or in
the SQL editor:

```sql
-- The queue: oldest first, with what recognition thought.
select id, kind, tree_id, dataset_species, species, condition, comment,
       ai_species, ai_confidence, ai_matches_dataset, duplicate_of,
       photo_path, created_at
from tree_contributions
where status = 'pending'
order by created_at;

-- Decide one.
update tree_contributions
set status = 'approved',            -- or 'rejected'
    reviewed_at = now(),
    reviewed_by = 'your name',
    review_note = 'optional'
where id = '...';
```

Approved rows are what gets sent on to יע"ד (or merged into the bundled tree
files) later.

## The collection

Reports count in the person's collection while pending and once approved,
never once rejected (`server/routes/collection.ts`): a confirmed tree under
the dataset's species, an updated or new one under the species recognition
found. New trees also count as `trees_discovered`.

## Setup

Apply `supabase/migrations/20261201120000_tree_contributions.sql`. Nothing
else: the storage bucket and upload route already exist.
