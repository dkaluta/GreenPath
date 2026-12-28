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

## More angles

A tree someone already photographed can get more photos: another angle, the
leaves, the bark. On the place step (web and phone), a tree near the pin that
has a report says so ("כבר צולם · 2 תמונות"), and new trees someone reported
there are listed too. Choosing one shows how sure recognition is so far and
"הוספת התמונה" in place of "המשך": the photo goes to that report, with no
details to fill in, and the thanks says how many photos the tree has now.

- `GET /api/contributions/near?lat=&lng=` lists the reports within 30 m, one per
  tree (the first report of a dataset tree; a new tree linked to an earlier one
  is that one), with the species as reported or recognised, the number of
  photos, recognition's confidence and whether the caller can still add one.
  Nothing about who sent them.
- `POST /api/contributions/:id/photos` adds one. The same checks as a report's
  own photo: the caller's own upload, taken in the last 30 minutes, geotagged to
  50 m and within 30 m of the tree. Not to a rejected report. At most 4 extra
  photos a report (`MAX_EXTRA_PHOTOS`), 2 of them from one person
  (`MAX_EXTRA_PHOTOS_EACH`), the reporter included.
- They are kept in `tree_contribution_photos`
  (`supabase/migrations/20261218120000_tree_contribution_photos.sql`), and the
  reviewer sees them beside the report's own photo.
- Adding one queues recognition again, on every photo of the tree together
  (below).
- They earn no points and add nothing to the garden: the report already counts
  that tree once. Deleting a sent photo deletes an angle the person added;
  deleting a report deletes its other angles too, whoever took them.

## Image recognition

`server/lib/treeRecognition.ts` runs after the report is saved (through
`waitUntil`, so it never slows the person down) and fills the `ai_*` columns:
whether it is a tree, the species, how sure, whether it matches the dataset's
species, and the condition. It is a hint for review, never a decision. With
[more angles](#more-angles), it looks at the report's photo and theirs together
(up to five), and is told they are the same tree.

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

Cost: one request with one photo per check on a walk, one per report, and one
more request, with all the tree's photos, per angle added.

### Identifying a tree to check

The photo taken to check a tree on a walk is looked at too, before the match
screen: `POST /api/identify` (`server/routes/identify.ts`) says which tree of
the data it is and which species it could be.

- **Which tree** (`server/lib/matchTree.ts`): the photo's geotag, taken at the
  shutter. It stays the tree the app asked about, unless the phone was clearly
  by another one, or the data and the photo both point to a neighbour. A fix
  vaguer than 20 m moves nothing. A photo picked from the gallery has no geotag.
- **Which species**: the same recognizer as reports, told the date, what usually
  flowers or fruits in Israel then (`server/lib/treeSeason.ts`, from general
  knowledge: **the Hasadna should go over that calendar**), and the species
  recorded nearby. Reports are now told the season too.
- **What the person is asked**: up to three species, one after the other, each
  over stock photos of it: "is this the tree?". Recognition's guesses, likeliest
  first, with how sure it is, and the species the data has, which goes first
  unless recognition is at least 70% sure
  (`client/features/verifications/identify.ts`). The person decides.
- **None of them**: it is still a tree. The answer is saved as `different` with
  the species the data had, or none, and the tree waits for a name, as does one
  they were not sure of.
- **Sending people to it**: `GET /api/trees/unidentified?bbox=`
  (`server/lib/unidentified.ts`) lists the trees waiting for a name. The walk
  goes past them before their neighbours, home's map shows them, and their card
  asks which tree it is. Nobody is sent back to their own. A tree stops waiting
  once more people name one species than say anything else, or a reviewer
  approves a report with one.
- **It never blocks a check.** The screen waits up to about 10 seconds; on any
  failure it asks about what the data says.

The geotag and the answer are kept in `public.tree_photos`
(`20261228120000_tree_photos.sql`): where a person stood, so only the server
reads it, it is in no export, and it is deleted with the photo and the account.
Until that migration is applied, or without the Claude key, `status` is `off`
and the app works as before. At most 100 photos a person a day are looked at.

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

Reviewers decide reports at `/api/review` (`server/routes/review.ts`); the web
has no screen for it now, so they call it by hand. The queue is oldest first;
each report shows its photo, a map with the pin and where the photo was taken,
what the person said, the national database's species and what recognition
guessed (a hint, never a decision). Approve, or reject with a reason from a
fixed list (`review_reason`) and an optional note. Reviewers never decide their
own reports, a report is decided once, and only one report of the same tree can
be approved. Points follow: see [Points](#points).

### Who reviews

`public.reviewers` lists them
(`supabase/migrations/20261214120000_reviewers.sql`). Anyone logged in can ask
to join (`POST /api/review/requests`; no screen offers it now). The request
waits in `reviewer_requests` until one of the Hasadna's team, a reviewer with
`can_grant`, approves or declines it; approving adds the person as a reviewer. A
declined person may ask again. Granters see only the username, the message and
how many reports the person made and got approved.

The first granter is added by hand in the SQL editor, with the `id` that
`GET /api/me` returns:

```sql
insert into public.reviewers (user_id, can_grant) values ('<user id>', true);
-- Make an existing reviewer a granter, or remove someone:
update public.reviewers set can_grant = true where user_id = '<user id>';
delete from public.reviewers where user_id = '<user id>';
```

Each row is a record in the national urban forest database's own terms:
`tree_code` is the tree's מזעץ (its 12-character Plus Code, as in
`app.digital-forest.org.il/trees/8G4P3QMF+MV8Q`), the dataset tree's own id for
confirm and update, or made from the pin for a new tree (`shared/treeCode.ts`);
`ai_species_he` is the species' Hebrew name as that database writes it (מין),
next to the scientific `ai_species`.

Approved rows are what gets sent on to יע"ד (see [Export](#export)), or merged
into the bundled tree files later.

## Export

The approved reports, as a file for הסדנא לידע ציבורי's volunteers, who keep יער
עירוני דיגיטלי:

```bash
curl -o reports.csv "https://your-address/api/maintenance/export" \
  -H "Authorization: Bearer $SUPABASE_SECRET_KEY"
```

```bash
curl -o reports.geojson "https://your-address/api/maintenance/export?format=geojson&since=2026-12-01" \
  -H "Authorization: Bearer $SUPABASE_SECRET_KEY"
```

- `format`: `csv` (the default: UTF-8 with a byte-order mark, so Excel shows the
  Hebrew) or `geojson` (a point per report, with the licence in it).
- `since`: only reports approved from then on, as a date (midnight UTC) or a
  time with an offset. Send the day after the last export to get only what is
  new.

It needs the server's secret key, like the other `/api/maintenance` jobs, and is
built in `server/lib/treeExport.ts`.

**Columns.** Where the national file (`trees_processed`) has a column for the
same thing, the export uses its name: `meta-tree-id` (the מזעץ), `location-x`
(longitude) and `location-y` (latitude), `meta-source` (`GreenPath`). The rest:
`report-kind` (confirm, update, new), `dataset-tree-id`, `dataset-species`,
`reported-species`, `reported-condition`, `comment`, `ai-species`,
`ai-species-he`, `ai-confidence`, `ai-matches-dataset`, `ai-condition` (empty
unless recognition finished and saw a tree), `photo-date`, `approved-date`,
`greenpath-report-id`, `duplicate-of`, and for a licensed photo `photo-url`,
`photo-licence` (`CC-BY-4.0`) and `photo-credit` (`GreenPath contributors`).

**What never goes out**: who reported it (no user id or username), the photo's
geotag, the exact time (only the day, in Israel), and the reviewer's name and
notes. Together those would show where and when a person walked. A comment that
starts like a spreadsheet formula (`=`, `+`, `-`, `@`) gets a leading
apostrophe, so the file is safe to open.

**Licences.** The data is derived from יער עירוני דיגיטלי and OpenStreetMap,
which are ODbL, so the export is ODbL too. Photos are CC BY 4.0, credited to
"GreenPath contributors", never to a username: one name on every photo of a
person would tie their walks together.

### Verified trees

The Hasadna's team (people in `public.reviewers` with `can_grant`) gets every
verified tree as one GeoJSON file, signed in as themselves, with no server key:
Settings → "העצים המאומתים", which only they see. It is
`GET /api/export/verified-trees` (`server/routes/export.ts`,
`server/lib/verifiedTrees.ts`), refused with a 403 to anyone else. Their
programs get what is new in it with a key instead: [The API](#the-api).

One point per tree, from two sources: the checks people made on walks and the
reports a reviewer approved. A tree is in the file when a reviewer approved a
report of it, when more people photographed a tree there than answered "no tree
here", or, for a new tree, when a second person reported it too. Each person
counts once a tree, by their latest answer. A tree nobody could name, or that
people disagree on, is in it with an empty `species`; one that is gone is not.

Each point has `meta-tree-id` (the מזעץ, a Google Plus Code, which also says
where the point goes), `species`, `finding` (`new`: the national data lacks the
tree; `identified`: it had no species for it, or another one; `confirmed`),
`dataset-species` (what the national data calls it: empty if nothing, null for a
new tree or one not in our copy), `verified-by` (`reviewer` or `walkers`),
`new-tree`, `condition`, how many people gave each answer (`people-same`,
`people-different`, `people-not-sure`, `people-no-tree`), `first-checked` and
`last-checked` (days in Israel) and `meta-source`. `species` is what the person
was asked about on the match screen and said yes to, which may be image
recognition's name rather than the dataset's. What never goes out is the same as
above, and the licence is ODbL too.

### The API

`GET /api/hasadna/trees` (`server/routes/hasadna.ts`) serves the Hasadna's
programs what GreenPath found that the national data lacks, as GeoJSON: new
trees, each with the מזעץ made from its place, and trees whose species people
told. The points are the ones above.

```bash
curl "https://your-address/api/hasadna/trees?since=2026-12-01" \
  -H "Authorization: Bearer $HASADNA_API_KEY"
```

- `finding`: `new` or `identified` for one kind, `all` to have the trees that
  were only confirmed too.
- `since`: only trees last checked on that day or later (Israel's days).

The key is the Worker secret `HASADNA_API_KEY`: a long random string
(`openssl rand -hex 32`) made for them alone. It opens only this address;
changing it ends the old one. Without it the address answers 503. A new tree
only one person reported is not served until a reviewer approves it.

### Photo consent

Beside the send button, the report screen (web and phone) says that sending
shares the photo under CC BY 4.0, credited to "GreenPath contributors", and the
report's details under ODbL (`contribute.licence` in
`client/lib/i18n/strings.ts`). The app then sends `photo_licence: "CC-BY-4.0"`,
stored on the row (`20261214120000_tree_contribution_photo_licence.sql`).
Reports sent before the line was there, or from an older phone app, have no
licence: they are exported without a photo, and their photos never leave
GreenPath.

### Photo links

A licensed photo's `photo-url` is a link to `GET /api/photos/:id`, signed by the
server (`server/lib/photoLinks.ts`) and good for 30 days, so a volunteer can
open it from the spreadsheet with no login. Export again for fresh links. On
every request the server checks the signature and that the report is still
approved and licensed, then serves the photo with its metadata taken out
(`server/lib/jpeg.ts`): the phone app's photos carry their GPS geotag and time
in EXIF, and those stay here. Changing `SUPABASE_SECRET_KEY` ends every link.

## The collection

Reports count in the person's collection while pending and once approved, never
once rejected (`server/routes/collection.ts`): a confirmed tree under the
dataset's species, an updated or new one under the species recognition found.
New trees also count as `trees_discovered`.

## Points

The team's points table (December 2026), in `shared/points.ts`. A person's stage
of growth follows their points: 50, 200, 500 and 1,200.

| What                                                          | Points                       |
| ------------------------------------------------------------- | ---------------------------- |
| a check of a tree on the map                                  | 10                           |
| ... that anyone checked in the last half year                 | 3 instead                    |
| ... that nobody had checked                                   | +15                          |
| ... of a species new to their garden                          | +10                          |
| ... that nobody checked for a year                            | +10                          |
| ... their first that day                                      | +10                          |
| a rare tree (`shared/rarity.ts`)                              | all of it doubled            |
| a surprise box, about one check in five                       | +5, 10 or 20, after doubling |
| a tree the map does not have                                  | 25, and 50 once confirmed    |
| no tree where the map has one                                 | 5, and 10 once seconded      |
| no shade where the map has it                                 | 5, and 5 once seconded       |
| a finished walk of at least 500 m                             | 20                           |
| a damaged tree, or "a tree is missing here" without its photo | 0                            |

- **Counting:** `server/lib/points.ts`, from the rows already stored, each time
  they are asked for. So a rejected report or a deleted photo takes its points
  with it, and a new number applies to everyone at once.
- **Confirmed** means a reviewer approved the report, or somebody else reported
  the same tree. **Seconded** means somebody else said the same. A "no tree"
  that somebody else then photographs is worth nothing.
- **Once in 30 days** for the same person and tree.
- **Not built yet:** 5 points for a better photo (nothing judges the photos), a
  tree "far from the usual routes" (undefined; only the year without a check
  counts), and the server refusing checks from more than 30 m away.

## Tree notes

A person can write a note on a tree they checked: free text, up to 1,000
characters, that nobody else is ever shown. So there is nothing to moderate or
report, and no note is in any export.

- **Writing:** on the thanks card after a check (`ThanksPage`), in the dashed
  box; a note they wrote on the same tree before is there to change.
- **Reading, changing, deleting:** `/notes`, from the garden once there is a
  note (`client/pages/collection/NotesPage.tsx`). Web only for now.
- **Who:** the writer alone. Every query in `server/routes/notes.ts` is held to
  the caller's own id, and the text is never logged. It is not end-to-end
  encrypted: whoever runs the database can read it there.
- **API** (signed in): `GET /api/notes`, `PUT /api/notes/:tree`,
  `DELETE /api/notes/:tree`.
- **Table:** `tree_notes` (`supabase/migrations/20261228130000_tree_notes.sql`),
  one note a person a tree, row level security on with no policies, deleted with
  the account.

These took the place of the set phrases people left for each other (tree
stories), which went in December 2026 with the phrases about the pavement
(access phrases), the leaderboard and their API. Their tables and SQL functions
are still in the database, unused: `tree_stories`, `tree_story_helpful`,
`tree_story_reports`, `tree_access_notes`, `leaderboard`, `leaderboard_city`.

## Demo mode

For showing the app live: one made-up tree, "the elusive plastic chair tree" (עץ
כיסא פלסטיק, _Sella monoblocca_), on Heshin Street by Bezalel's campus in the
Russian Compound, across from the Magistrates' Court. Tap it, choose "בדיקת
העץ", photograph a plastic chair, and the photo is identified as the plastic
chair tree.

- **On and off.** Off by default, and kept on the device only
  (`client/features/demo/mode.ts`). Web: open any page with `?demo=1` (`?demo=0`
  turns it off), or hold the "רחוב מוצל" legend on the home map for a second.
  Phone: hold the "report a tree" button, or open `greenpath://?demo=1`. A small
  "דמו" badge shows while it is on.
- **The tree** is in `shared/demo.ts`, with its מזעץ from `treeCode()`. The map
  style draws it from a `demo-trees` GeoJSON source in the browser or on the
  phone, with copies of the real tree layers, so it looks and taps like a real
  tree. It is never in the database, the tree tiles or the routing data.
- **Nothing is sent.** In demo mode the photo is only uploaded once a real tree
  is chosen. A report of the demo tree never reaches `fetch` (`sendContribution`
  on the web, `createContribution` on the phone): it is answered on the device,
  and the identification comes from `demoIdentification()`, not the recognition
  model.

## Setup

Apply `supabase/migrations/20261201120000_tree_contributions.sql`. The storage
bucket and upload route already exist. For recognition, add `ANTHROPIC_API_KEY`
(above).
