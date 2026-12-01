# 8. Reporting trees

People photograph trees from the map ("דיווח על עץ", the tree button above "my
location" on the phone's home screen, `/contribute`), and every report waits for
review before it changes anything. Nothing here writes to the יער עירוני דיגיטלי
data or the `trees` table.

## The flow

1. **Camera.** The live camera only: no gallery and no file picker, so every
   photo is taken there and then. The shutter waits for a location precise to 50
   m, read at the moment the photo is taken (the geotag). Phones only, like the
   rest of `/navigate`.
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

There is no review screen yet. Review in the Supabase dashboard (Table Editor →
`tree_contributions`, photos under Storage → `event-images`), or in the SQL
editor:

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

Reports count in the person's collection while pending and once approved, never
once rejected (`server/routes/collection.ts`): a confirmed tree under the
dataset's species, an updated or new one under the species recognition found.
New trees also count as `trees_discovered`.

## Leaderboard

`/leaderboard` (from the collection page and the app menu) ranks people by the
trees they checked and reported **this week** (from Sunday at midnight, Israel
time), **this month** and **ever**. People appear only by their generated
username, shown `dir="ltr"`; the API returns no ids, and the caller's own row is
marked instead.

**Points.** Per person, per tree, counted once at its best:

| What                                | Points |
| ----------------------------------- | ------ |
| a tree check (`tree_verifications`) | 1      |
| a report waiting for review         | 1      |
| a report a reviewer approved        | 3      |
| a report a reviewer rejected        | 0      |

Why this rule: a pending report earns no more than a check, so a burst of
made-up reports gains little before review, and rejection takes it away again;
real reports are worth waiting for. A tree is its יע"ד id (a check and a report
of the same tree are one tree), so checking or reporting the same tree again
adds nothing. Reports already need a fresh camera photo with a precise geotag
and cannot repeat while pending (above).

**National or local.** The board is national. A city gets its own board once at
least `LOCAL_BOARD_MIN_CONTRIBUTORS` (20, in `shared/schemas/leaderboard.ts`)
different people checked or reported a tree there in that period; until then the
screen shows the national board and how many people the city still needs. The
person's city is where most of their points ever were. A check or report belongs
to the city whose boundary (`server/data/cities.json`) its lat/lng is in, stored
in the `city` column when it is saved (`cityIdAt` in
`server/lib/routing/cities.ts`). Rows saved before the leaderboard, and rows
outside every city, count nationally only.

**API.**
`GET /api/leaderboard?period=week|month|all&scope=auto|national|<city id>`
(login required) returns the top 50 and the caller's own row, with `local`
saying how close their city is to its own board. `server/routes/leaderboard.ts`
makes one or two calls to the SQL functions `leaderboard_city` and `leaderboard`
in `supabase/migrations/20261201130000_leaderboard.sql`, which do all the
counting; only the service role may call them. The response may be cached
privately for a minute.

## Setup

Apply `supabase/migrations/20261201120000_tree_contributions.sql`, then
`20261201130000_leaderboard.sql` for the leaderboard. Nothing else: the storage
bucket and upload route already exist.
