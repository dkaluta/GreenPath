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
the data it is and what species it looks like.

- **Which tree** (`server/lib/matchTree.ts`): the photo's geotag, taken at the
  shutter. It stays the tree the app asked about, unless the phone was clearly
  by another one, or the data and the photo both point to a neighbour. A fix
  vaguer than 20 m moves nothing. A photo picked from the gallery has no geotag.
- **Which species**: the same recognizer as reports, told the date, what usually
  flowers or fruits in Israel then (`server/lib/treeSeason.ts`, from general
  knowledge: **the Hasadna should go over that calendar**), and the species
  recorded nearby. Reports are now told the season too.
- **What the person is asked**: recognition's species when it is at least 50%
  sure and the data has none, or at least 70% sure and the data says otherwise;
  the label says it is from the photo, and how sure. The person still decides.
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

Reviewers decide reports at `/review` (`client/pages/review/ReviewPage.tsx`,
server `server/routes/review.ts`). The queue is oldest first; each report shows
its photo, a map with the pin and where the photo was taken, what the person
said, the national database's species and what recognition guessed (a hint,
never a decision). Approve, or reject with a reason from a fixed list
(`review_reason`) and an optional note. Reviewers never decide their own
reports, a report is decided once, and only one report of the same tree can be
approved. Points follow: approved is 3, rejected drops out of the leaderboard.

### Who reviews

`public.reviewers` lists them
(`supabase/migrations/20261214120000_reviewers.sql`). Anyone logged in can ask
to join from the line under the collection page's cards. The request waits in
`reviewer_requests` until one of the Hasadna's team, a reviewer with
`can_grant`, approves or declines it in the review screen's "Requests to join"
tab; approving adds the person as a reviewer. A declined person may ask again.
Granters see only the username, the message and how many reports the person made
and got approved.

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
`server/lib/verifiedTrees.ts`), refused with a 403 to anyone else.

One point per tree, from two sources: the checks people made on walks and the
reports a reviewer approved. A tree is in the file when a reviewer approved a
report of it, or when more people answered "yes" than "wrong" or "no tree here".
Each person counts once a tree, by their latest answer. A tree people disagree
on evenly, or that is gone, is left out.

Each point has `meta-tree-id` (the מזעץ, a Google Plus Code, which also says
where the point goes), `species`, `verified-by` (`reviewer` or `walkers`),
`new-tree`, `condition`, how many people gave each answer (`people-same`,
`people-different`, `people-not-sure`, `people-no-tree`), `first-checked` and
`last-checked` (days in Israel) and `meta-source`. `species` is what the person
was asked about on the match screen and said yes to, which may be image
recognition's name rather than the dataset's. What never goes out is the same as
above, and the licence is ODbL too.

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

## Tree stories

A short note about a tree, built from set phrases: there is no free text
anywhere in the feature. A note is one template with each blank filled from a
fixed word list, for example "{thing} ahead" with "shade", "Try {activity}
here", or "This tree {quality} {season}" (`STORY_TEMPLATES` and `STORY_WORDS` in
`shared/schemas/story.ts`). Only the keys are stored, and every template and
word has its own Hebrew, Arabic and English text (`stories.templates` and
`stories.words` in `client/lib/i18n/strings.ts`), so a note shows in the
reader's language.

- **Where:** on the web, the thanks card after a check (`ThanksPage`): one
  phrase to leave, and the most helpful one someone else left, to mark helpful.
  The tree stories page, its marks on the map and the phone apps' screens are
  gone (December 2026, docs/12-design-review.markdown), so reporting a note and
  deleting one's own have no button now; the API below still does both.
- **Who:** nobody. A note is shown with the day and no sign of who wrote it: no
  username, no name. Only its writer is told it is theirs ("your note"), so they
  can delete it. No user id or username leaves the server with a note.
- **Writing:** only standing by the tree: a location read just now (at most 2
  minutes old), precise to 35 m, within 30 m of the tree as the tree data has
  it. One note per person per tree, five active notes per tree, ten a day.
- **Helpful:** anyone else can mark a note helpful. The most helpful come first.
  A note nobody marked helpful in 60 days fades: it is dimmed, goes last, and
  frees its place on a full tree. Each mark is a leaderboard point for the
  writer, up to three a note; a note does not count as a tree
  (`supabase/migrations/20261218140000_story_points.sql`).
- **Reporting:** a note can be reported as not true, no longer so, or something
  else. Whoever reported it no longer sees it; three reports set `hidden_at` and
  hide it from everyone. Nothing unhides it from the app: look in
  `tree_story_reports` and clear `hidden_at` in the SQL editor, or delete the
  note.
- **API** (`server/routes/stories.ts`, all signed in): `GET /api/stories?tree=`,
  `GET /api/stories/trees?bbox=`, `POST /api/stories`,
  `POST|DELETE /api/stories/:id/helpful`, `POST /api/stories/:id/report`,
  `DELETE /api/stories/:id`.
- **Tables:** `tree_stories`, `tree_story_helpful` and `tree_story_reports`
  (`supabase/migrations/20261218130000_tree_stories.sql`), row level security on
  with no policies, as every table here.

## Access phrases

What the pavement by a tree is like for a stroller, a walker or a wheelchair,
from a small fixed set: "roots lift the pavement", "low branches", "sidewalk
narrowed" and "bench in the shade here" (`ACCESS_PHRASES` in
`shared/schemas/access.ts`, words in `accessPhrases` in
`client/lib/i18n/strings.ts`). A sibling of tree stories, under the same rules:
no free text, only the key is stored, and each phrase shows in the reader's
language.

- **Where:** they were said on a section of the tree stories page, which the web
  and the phones no longer have; the ones already said still show on step-free
  routes (below).
- **Who:** nobody. A phrase is shown with how many people said it, never who.
  Only the person who said one is told it is theirs, so they can take it back.
- **Saying one:** only standing by the tree, from a fresh, precise location, as
  for a note (the same check, `treeHere` in `server/routes/stories.ts`). One
  phrase per person per tree (`unique (tree_id, user_id)`), twenty a day.
  Choosing a phrase someone else said there confirms it ("Yes, it's here").
  Saying one's own again keeps it fresh ("Still so"). It counts from people who
  said it in the last 180 days (`ACCESS_FADE_DAYS`): a narrowed sidewalk is
  often building work, and roots get fixed.
- **On step-free routes** (`hills=gentle`): every phrase whose tree is within 20
  m of the way is a warning on the stretch next to the tree (`access_notes` on
  the route, with `segment`, the piece of the line it is on). The route screen
  counts them on the route's card, lists them under the cards, and puts a dark-
  ringed sun dot on the map at each tree (`kind: "access"` markers). On the
  walk, the small line under the time left says "In 50 m: Low branches" from 80
  m before the stretch (`accessAhead` in `client/features/access/words.ts`), on
  the web and the phone.
- **Route choice:** only once `ACCESS_CONFIRMED_BY` (3) people have said the
  same phrase at the tree. Then the street piece nearest the tree, within 20 m,
  costs 6 times its length for a barrier (as a steep stretch does), or 85% for a
  shaded bench (as a bench does). See
  [Stairs and benches](06-shade-routing.markdown#stairs-and-benches).
- **API** (`server/routes/access.ts`, all signed in): `GET /api/access?tree=`,
  `POST /api/access` (say or confirm one), `DELETE /api/access?tree=` (take
  one's own back).
- **Table:** `tree_access_notes`
  (`supabase/migrations/20261222135757_tree_access_notes.sql`), row level
  security on with no policies, as every table here. No leaderboard points.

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

Apply `supabase/migrations/20261201120000_tree_contributions.sql`, then
`20261201130000_leaderboard.sql` for the leaderboard. The storage bucket and
upload route already exist. For recognition, add `ANTHROPIC_API_KEY` (above).
