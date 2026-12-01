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

### Claude

The recognizer sends the photo to Claude (`claude-opus-5-5`, low effort) with
the dataset's species for a confirm or update, and asks for an answer in the
shape of `recognitionSchema` (structured output, checked again before it is
stored). The reviewer notes come back in Hebrew. If a safety classifier
declines, the API retries on another model (`fallbacks: "default"`); a refusal
that stands, an API error, a timeout or an answer that does not fit all end as
`ai_status = 'failed'`, never as an error for the person reporting.

**It is off until there is a key.** Set `ANTHROPIC_API_KEY` (a Claude API key
from platform.claude.com, `sk-ant-...`) in `.env` for local runs and as a Worker
**Secret** in production (`npm run secrets:push`, see
[4. Deploy](04-deploy.markdown)). Without it reports are saved with
`ai_status = 'skipped'`, exactly as before, and nothing calls the API. Never put
the key in a `VITE_` variable or in code.

Cost: one request with one photo per report.

### Re-running

Right after a report, recognition runs in `waitUntil`, which Cloudflare stops 30
seconds after the response, so each attempt there gets 25 seconds and no
retries. Rows can end `failed`, or stay `queued` if the job was cut off. To
re-run them (oldest first, up to `limit`, default 10, at most 50):

```bash
curl -X POST "https://your-address/api/maintenance/recognize?limit=10" \
  -H "Authorization: Bearer $SUPABASE_SECRET_KEY"
```

It retries `failed` rows and `queued` rows older than 10 minutes, waits for them
(2 minutes and 2 retries each), and answers `{ "tried": n, "ids": [...] }`;
check each row's `ai_status` for the result. It needs the server's secret key,
which already has full access to the database, so it opens nothing new. It
answers 503 while `ANTHROPIC_API_KEY` is not set.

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

## Setup

Apply `supabase/migrations/20261201120000_tree_contributions.sql`. The storage
bucket and upload route already exist. For recognition, add `ANTHROPIC_API_KEY`
(above).
