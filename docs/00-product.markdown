# 0. The product: המסלול הירוק (GreenPath)

A Hebrew, right-to-left app for walking in the shade of street trees. It is
built with הסדנא לידע ציבורי (the Public Knowledge Workshop), on top of their
**יער עירוני דיגיטלי** (Digital Urban Forest, יע"ד), a database of Israel's
street trees.

Sources:

- Pitch deck (Figma Slides): https://www.figma.com/slides/V67IqKiTX9WX28lc28SRoL
- Design file (Figma): https://www.figma.com/design/0o5WXuCJZgpvKmoM8FypEF
  - page `השראות`: mood boards
  - page `שפה גרפית` (`100:411`): the tree illustrations
  - page `wireframes` (`100:21`): the nine screens and the base components

## The problem

1. Walking down a street with no shade is hard during the long Israeli summer.
2. The street-tree database is incomplete, and few people help map it.

## Who it is for

- People who walk and are hot for ten months of the year
- People who walk for fun or exercise
- Curious people, and people who want to help the database

## Values

נגישות (accessibility), בריאות וכושר (health and fitness), איכות הסביבה (the
environment).

## What we are building

1. **ניווט ליעד דרך הצל**: navigate to a destination along the shadiest route.
2. **הליכה חופשית עם משימות**: a free walk of a chosen length, with tasks along
   the way. The last of its loops is **מסלול הגילוי**, the one that passes the
   most trees nobody has checked yet, everywhere routes are offered: in the
   bundled cities and on the whole country's graph alike.
3. **אוסף עצים אישי**: a personal collection of the trees you have verified.

Not in scope: cycling or driving directions, public transport, and voice
guidance while driving.

## Screens and flow

The order comes from the information-architecture slide. Each screen has a route
in `client/App.tsx` and a page in `client/pages/`.

| #   | Screen       | Hebrew       | Route               | Figma node   |
| --- | ------------ | ------------ | ------------------- | ------------ |
| 1   | Home (map)   | בית          | `/`                 | `100:36`     |
| 2   | Free walk    | הליכה חופשית | `/walk`             | `100:74`     |
| 3   | Choose route | בחירת מסלול  | `/route`            | `100:112`    |
| 4   | Navigation   | ניווט        | `/navigate`         | `100:141`    |
| 4a  | Report       | דיווח        | `/navigate/report`  | `100:181`    |
| 5   | Stop here    | עצרו כאן     | `/navigate/stop`    | `100:223`    |
| 6   | Photograph   | צילום        | `/navigate/capture` | `100:255`    |
| 7   | Match        | התאמה        | `/navigate/match`   | `100:275`    |
| 7a  | Thanks       | תודה         | `/navigate/thanks`  | `1860:2421`  |
| 7b  | Level up     | עליית שלב    | `/navigate/level`   | `1762:27980` |
| 8   | Summary      | סיכום        | `/summary`          | `100:297`    |
| 9   | Collection   | אוסף ופרופיל | `/garden`           | `100:321`    |

```
בית ─► ליעד ─────────────► בחירת מסלול ─► ניווט ─► סיכום ─► אוסף ופרופיל
  └──► הליכה חופשית ─► הגדרת הליכה ──────────┘  │
                                                ├─► דיווח (any time while navigating)
                                                └─► עצרו כאן ─► צילום ─► התאמה ─► back to ניווט
```

## Product rules

These are decisions, not suggestions. Code that breaks one is a bug.

### Usernames are pseudonymous

- A person is shown by a **username** that is generated for them: three random
  English words separated by spaces, like `gentle shady olive`. People do not
  type their own, so a real name can never end up as one. The rules and the
  generator are in `shared/schemas/profile.ts`.
- Never show, return or log a real name or an email address in the UI, in an API
  response about another user, or in anything public such as the tree collection
  or verification credits.
- The `profiles` table (`supabase/migrations/`) holds the username. Nothing else
  about the person is stored in it.

### Sign-in uses passkeys

- The way to sign in is a **passkey** (WebAuthn), through Supabase Auth's
  passkey support. No password.
- Signing up asks for an email, a link (or code) sent to it, then a passkey.
  Signing in is the email and then the passkey. An account can have a passkey on
  each device. The email is used **only** for those links and codes: to sign up
  and to recover the account (a lost passkey, a new device). It is never shown,
  never stored outside Supabase Auth, and never returned by the API.
- The starter kit's email-and-password and Google sign-in are removed.
- How it is built and set up: [3. Passkey sign-in](03-passkeys.markdown).

### Turn-by-turn navigation works everywhere; tree reports are mobile only

- The route screen offers "Let's go" on every device, from any start, and the
  walking screen (`/navigate`) runs in desktop browsers too. It follows the
  person's location, asks for it if need be, and offers a new route when they
  are off this one.
- On the phone apps the walk also speaks, with the phone's own voices in the
  app's language: only the turns and a tree to check ahead. It is on by itself
  while the sound goes to earbuds or headphones and off on the phone's speaker,
  a switch on the walk screen overrides that, and other audio is lowered under
  it, not paused. While it speaks, it replaces the taps; the taps stay for when
  it is off. See [mobile/README.md](../mobile/README.md).
- On the web, walking up to a tree to verify (30 m ahead) opens its panel with a
  chime, a buzz and, with the page out of view, a notification. With the screen
  locked the page cannot run, so the server sends those alerts by Web Push at
  the times the walker should reach each tree. See
  [12. Design review](12-design-review.markdown).
- Reporting and checking trees (the rest of `/navigate`, and `/contribute`) need
  a camera and a precise location, so they run only on **mobile web** and in the
  **React Native** app. On a desktop browser those routes show a "continue on
  your phone" screen instead. The check is `canNavigateHere()` in
  `client/lib/device.ts`, and the route guard is `<RequireMobile />`.
- Planning (home, choosing a route) and the collection work everywhere.

### Where the map opens

- Every map opens where the last one was left (kept on the device,
  `client/features/map/startView.ts`), so moving between screens never pans from
  somewhere else.
- On a first visit, and for a walk when the browser gives no location, the app
  uses a rough location from the person's IP address: Cloudflare's lookup, which
  `GET /api/where` reads back and does not store. It is city-level at best, so a
  walk that starts there says so and offers to pick a start, and it never starts
  turn-by-turn navigation. Givatayim is the last resort.

### Three languages, right to left first

The app speaks **Hebrew** (the default), **Arabic** and **English**. Right to
left is the normal case here, not an afterthought, and Arabic must work as well
as Hebrew.

- Every word on the GreenPath screens lives in `client/lib/i18n/strings.ts`.
  Hebrew is the source; Arabic and English must have the same keys, or
  `npm run typecheck` fails. Read them with `t`:
  `import { t } from "@/lib/i18n"`, then `t.nav.map`.
- The language is picked once per page load in `client/lib/config.ts`: the
  person's saved choice, else their browser's languages, else Hebrew. `LANG` and
  `DIRECTION` follow from it, and `<html lang dir>` is set to match.
- The language choice in the app menu saves the choice and reloads, so text,
  direction, dates and the calendar all change together.
- CSS uses logical properties only: `margin-inline-start`, `inset-inline-end`,
  `text-align: start`, never `left` or `right`. This is the rule in
  `client/styles/global.css`.
- Icons that point a way, such as back arrows, chevrons and turn arrows, flip in
  RTL. Icons that show a real-world direction, such as a compass or a map turn,
  do not.
- Numbers, distances and times use `Intl` with the current `LANG`, never
  hand-built strings.
- Text from users, such as reports, can be in any script: use `dir="auto"`.
  Usernames are English words, so show them with `dir="ltr"`.
- One font family, **GreenPath Trilingual**, covers Hebrew, Arabic and Latin
  (`client/styles/fonts.css`).
- Hebrew and Arabic address the reader in the plural by default ("חפשו",
  "ابحثوا"). In the app menu (on the phone, the map button's menu) they can pick
  feminine or masculine instead; the choice is kept on the device and, when
  signed in, with the profile. Write each such string once with gender markers,
  which `client/lib/i18n/address.ts` resolves: Ivrita's notation in Hebrew
  (`חפש/י/ו`, `שלך(ם)`, `[אתה|את|אתם]`), and the same idea in Arabic
  (`ابحث/ي/وا`, `موقعك(م)`, `[اختر|اختاري|اختاروا]`, see
  `client/lib/i18n/arabic.ts`). The tests fail if a marker is left in any form.
- Check every screen in every language on offer.

### Phone and desktop layouts

- **Phone** (the wireframes): the map fills the screen. Floating pill controls
  sit on top, and everything else is a bottom sheet.
- **Computers get a QR code, not the app** (28.12.2026): a yellow screen with
  the logo and a code that opens greenpath.org.il on a phone
  (`client/features/launch/DesktopSplash.tsx`). A computer is a device with a
  mouse that does not call itself a phone, whatever the window's size
  (`isComputer()` in `client/lib/device.ts`); tablets keep the app. Two
  addresses stay open there: `/settings`, where the Hasadna's team downloads the
  verified trees, and `/signin`. What is said about desktop below is for those
  and for wide tablets.
- **Desktop**: laid out like Google Maps. A narrow rail on the start side (menu,
  collection, recents), a floating search-and-results panel next to it, and the
  map controls (my location, zoom) in the bottom corner. "Start" is the right
  side in Hebrew and Arabic and the left in English, so the whole layout
  mirrors.
- Desktop is for exploring and planning; turn-by-turn stays on phones.
- **No map toggles**, on the web or the phone apps: no filter chips, no layers
  menu, no show or hide buttons. The map always shows the shade, the parks and
  the trees. The phones' map capsule keeps only a settings menu (the form of
  address in Hebrew and Arabic, and the map's credits), my location, and on a
  walk the voice.
- **Credits in the settings, and the map's (i).** The settings have a row of map
  credits, "OpenStreetMap / OpenFreeMap / MapLibre / יע״ד / Apple Weather", each
  name a link (`client/features/map/credits.ts`); MapLibre's opens its licence,
  which the apps carry. The weather is Apple's own attribution mark on the web
  and in the iPhone's credits sheet (WeatherKit's, in the app's language; a
  native menu shows no images, so the iPhone's menu opens the sheet, where יע״ד
  is spelt out too); Android's menu writes "Apple Weather", in English in every
  language. Under them: the weather data from Apple has been modified, as
  Apple's terms ask. On the map itself, MapLibre's (i) in the app's look (a
  brown "i" on a light circle) holds "© OpenMapTiles © OpenStreetMap
  contributors", as their licences ask: open at first on the web, folded once
  the map moves; on the phones it opens MapLibre's own credits dialog. In the
  bottom start corner on phones (above the greeting on the web) and the end
  corner on desktop.
- **Every screen lives in that frame.** The home screen builds it itself; every
  other screen is a `<MapScreen>` (`client/features/map/MapScreen.tsx`), which
  puts it over the map:
  - **Desktop:** the same rail (menu, map, collection) and the screen in the
    floating panel next to it, as Google Maps shows directions and place
    details, with a back button and the title at its top and the location and
    zoom buttons in the bottom end corner. Walk setup, route choice, summary,
    collection, sign-in, "not found" and "continue on your phone" all open this
    way.
  - **Phone:** round back and menu buttons float over the full-screen map, and
    the screen is a bottom sheet (walk setup, route choice, navigation, "not
    found"), as in the wireframes. The screens the wireframes draw as a full
    page (summary, match, collection, sign-in) are a full page with the same
    back and menu buttons on top. The report and stop sheets rise over the map
    too, and the camera stays a full-screen dark viewfinder.
  - Route choice draws the routes on the map (Figma Ready for dev, 1841:3875):
    the chosen one yellow, the others brown; tapping one chooses it. Each is
    dashed where it is in the sun (a run of pieces less than half shaded, 20 m
    or longer), so a high share of shade cannot hide one long stretch in the
    sun. A card says how long the walk is and how many of its minutes are in the
    shade. Navigation draws what is left of the walk in yellow, dashed where it
    is in the sun (`routeLines` and `walkLines` in
    `client/features/routes/lines.ts`).
  - The summary's shade is the walk actually taken, not the plan: each location
    fix on the walk, snapped to the route, adds the metres since the last and,
    along the route, their shade (`client/features/walks/walkShade.ts`). As in
    the Figma nothing more is said of it, unless none was measured: then a line
    says why. Once the walk is saved the person can rate how shaded it really
    was (`PUT /api/walks/:id/rating`), and under the points stands how much of
    the last tree's street people have checked, from one percent up
    (`GET /api/challenges/street`; the street's name comes from the map's tiles,
    `server/lib/street.ts`). The web keeps the walk's shade in the walk on the
    device and sends the walked share to `POST /api/walks`; the iPhone's walk
    card shows the same.
  - The short route (המסלול הקצר) is a card like the others, last. For a while
    in December 2026 it was only compared with, not offered; the screens of
    27.12 brought its card back.
- The match screen shows stock photos of the species (whole tree, trunk, leaves,
  fruit) from `client/public/trees/`, and the person's own photo in a circle
  under them. They are from iNaturalist, CC0, CC BY or CC BY-SA, with the
  photographer's name on the photo
  (`client/features/verifications/stockPhotos.ts`, 16 species, `whole` missing
  for one). A species without any shows the person's photo large, with its
  signs.
- Which tree it is, and its species, come from the photo: its geotag, image
  recognition, the season and the trees around. The screen asks about up to
  three species in turn; a tree none of them fits is saved as a tree with no
  species, and other people are sent to it to name it. See
  [Identifying a tree to check](08-tree-contributions.markdown#identifying-a-tree-to-check).
- A check goes camera, match, thanks, then back to the walk. The route is kept
  on the device meanwhile (`client/features/routes/keptRoute.ts`), so the walk
  goes on where it was. The thanks card gives the points one step at a time
  ([13. Points](13-points.markdown)), says only now that a tree is rare, and has
  a box for a private note on it (docs/08, Tree notes). The map behind the cards
  keeps the route and the other trees to verify
  (`client/features/routes/CheckMap.tsx`). The first tree, and each one that
  reaches a stage, opens the level-up screen. Its turning trees are the
  designers' 3D models, still under reduced motion: `scripts/growing-tree.ts`
  makes `client/features/collection/growth/` from their OBJ files, and they are
  drawn live with a soil grain, on a canvas on the web (`GrowingTree.tsx`) and
  by a small native view on the phones (`mobile/modules/turning-tree`).
- In the garden every tree can be tapped: it turns yellow and opens a sheet with
  how to know it, where to look and "navigate to one nearby", brown for a kind
  still to find and light blue for a tree already found
  (`client/features/collection/TreeSheet.tsx`). The button asks for the location
  and opens the ways to walk to the nearest such tree within about a kilometre
  (`nearby.ts`), of the same species for a found tree, else of the same kind.
  Trees whose species the data does not know are never offered, and those are
  most of them: around Givatayim and Ramat Gan about 100 of 33,000 trees have a
  species, so there it will usually find none; Tel Aviv's survey has them.
- A tree's page (`/garden/<species>`) has how to tell it, the months it blooms
  and a map of where it comes from, for the ten species with facts
  ([14. Tree facts](14-tree-facts.markdown)); then the ones the person checked,
  their photo with a way to delete it, and their own private notes on them.
- The summary says "you arrived" only when the walk reached its destination. The
  rating of the shade ("was the route really shaded?", 1 to 5) is saved with the
  walk (`walks.shade_rating`, `PUT /api/walks/:id/rating`) and used for nothing
  yet. It shows only when the database has the column.
- The app menu and the round map buttons are in
  `client/features/map/chrome.tsx`. The app menu (the profile button) holds the
  pseudonymous username, the collection, the settings and signing in or out.
- The web has only the screens of the Figma's newest full flow (שפה גרפית,
  "פלואו מלא", 1520:1055): the table above, sign-in and settings, and `/review`
  for reviewers (docs/08, Reviewing). The leaderboard, the tree stories page and
  the starter kit's own pages (events, demos, the component gallery, `/design`)
  are gone from it. The phone apps have the same set: their tree stories screen
  (and its marks on the map) and the access notes said from it are gone too, and
  so are the server's routes for them.
- The garden opens signed out too: every kind still to find drawn dashed, and
  the way to the first tree (`CollectionPage`). So do the points and the notes.
- No sign-in wall: the first thing that needs an account makes a temporary one,
  with a generated name, which can be saved later with an email and a passkey.
  Signing in to an account you already have moves everything into it. An unsaved
  account away for 30 days can lose its name to someone new, and then gets a new
  one (docs/12-design-review.markdown, Temporary accounts).
- A pressed button sinks a little under a faint wash of the brand green and
  springs back when let go, in place of the browser's blue tap square on phones
  (`client/lib/press.ts`).

### One look, coloured by the time of day

- One look, the Figma's light one, on the web and the phone apps: no dark theme
  and no Display setting. The phones stay light whatever the phone is set to
  (`userInterfaceStyle: "light"` in `mobile/app.json`).
- The map's colours follow the time of day where the map is
  (`client/features/map/timeOfDay.ts`): the Figma's map as it is at midday, a
  little of the sky's blue (תכלת) in the morning, of the yellow (צהוב) in the
  evening and of the brown (חום) at night. Only the Figma's own colour variables
  are mixed in, never a new colour, and the route, the markers and the labels
  keep theirs. The map checks every minute and changes in place.
- The camera screen is always dark.

### The map: the final design in Figma

The base map follows the final map designs on Figma's "שפה גרפית" page (Section
1, "מפה · גרסאות סופיות · בהירה", frames 723:6740 and around): the city's blocks
are green, the streets white with no casing, buildings a paler green, and the
street trees dark crowns (irregular polygons) with pale notches. There is no
dark map.

| Map layer     | Colour (midday)         |
| ------------- | ----------------------- |
| Land (blocks) | `#AFCBAF`               |
| Parks         | `#9FC29E`               |
| Buildings     | `#BDD5BC`               |
| Streets       | `#F5F5F5`               |
| Tree crowns   | `#76956E`               |
| Water         | `--color-sky` `#D9E7FF` |
| Labels        | `--color-text` brown    |

Streets keep the Figma's four widths (main 7.5, residential 4.6, service 2.2,
footpaths 1.6 px at zoom 15) and grow to scale as the map zooms in. The trees
cast shadows where the sun is now, on the web and the phones (`useTreeShadow`);
buildings cast none on the map. The crowns are plain, as Ready for dev draws
them; their icons are drawn by `scripts/map-icons.py` into `client/public/map/`.
Over the drawn map lies Ready for dev's "Noise & Texture" grain
(`client/public/map/paper-grain.png`, black at 33% in overlay blend; the garden
has it too), in place of the old land speckles. The Figma's faint yellow grid
and the hatching in parks are not drawn.

The values are the `--map-*` tokens in `client/styles/tokens.css`. The map style
(`client/features/map/style.ts`) reads them while the app runs, so the map and
the UI stay in the same palette, and tints them for the time of day (above).
Labels are in the app's language where OpenStreetMap has the name in it
(`name:he`, `name:ar`, `name:en`), else the local name. Points of interest stay
few: no shops, and no drinking fountains or benches (gone as a feature, on the
web and the phones). Each named park has a marker instead: a light badge with a
bench glyph (`PARK_MARKER` in `client/features/map/style.ts`, `parkBadgeIcon` in
`markerIcons.ts`), on the base map's `poi` points of class `park`, from zoom 15,
the badges giving way to each other and to the labels. The bench standing for a
park awaits the designers' approval.

Labels are set in **IBM Plex Sans**, with Hebrew from IBM Plex Sans Hebrew and
Arabic from IBM Plex Sans Arabic, as glyphs the app serves itself
(`client/public/glyphs/`, about 1.7 MB for the two weights, made by
`scripts/map-glyphs.py`; OFL, licence beside them). The fontstacks are
`labels-regular` and `labels-bold` (`LABEL_FONTS` in
`client/features/map/style.ts`): they say nothing of the font, and leave out
"Plex", a Reserved Font Name.

Plex is a stand-in until HaGilda's **TheBasics** is licensed. To swap it in, run
`scripts/map-glyphs.py` once per weight on the TheBasics files (any .ttf, .otf,
.woff or .woff2, with `--hebrew` and `--arabic` if those scripts come in
separate files); it rewrites `labels-regular` and `labels-bold`. Then replace
`client/public/glyphs/LICENSE.txt` with TheBasics' terms, once they are known to
allow serving its glyphs from our site. Nothing else changes: the web and the
phone load the same files from the site. Keep the font files themselves out of
the repository.

### Flat, with no building shadows

The map lies flat and faces north, and cannot be tilted: there is no 3D view.
The buildings cast no shadows on the map, on the web or the phone. Routing still
counts the buildings' shade (docs/06-shade-routing.markdown); only the map
leaves it out.

## Graphic language

| Token          | Hex       | Use                                     |
| -------------- | --------- | --------------------------------------- |
| `--color-bg`   | `#F5F5F5` | the page                                |
| `--color-text` | `#584533` | text, icons, primary buttons (brown)    |
| `--color-leaf` | `#80AF80` | brand green, shaded streets, the header |
| `--color-sky`  | `#D9E7FF` | water, light highlights                 |
| `--color-sun`  | `#F1F58D` | the yellow blob behind headings, sun    |

Type is **GreenPath Trilingual**, our own name for one family covering Hebrew,
Arabic and Latin, in weights 400 to 700. Today it is IBM Plex Sans, Plex Sans
Hebrew and Plex Sans Arabic, IBM's own files served from
`client/public/fonts/greenpath-trilingual` (OFL, licence beside them), the same
font as the map labels. The name is ours because "Plex" is a Reserved Font Name,
and because it outlives the stand-in. Like the labels, it stands in until
HaGilda's TheBasics is licensed; the phone app keeps the system font. Buttons
and controls are pill-shaped (`--radius-pill`), and floating map controls use a
soft shadow (`--shadow-float`).

## Technology (from the deck)

- **Data**: Meta's CHMv2 canopy-height map, יער עירוני דיגיטלי, and the ShadeMap
  API for computing and showing shadows.
- **Navigation**: a shade-aware routing algorithm on OpenStreetMap data.
  **Decided and built**: our own small router on Workers over precomputed street
  graphs, one per supported city (Givatayim, the pilot, then Ramat Gan, Acre and
  Netanya; Tel Aviv-Yafo and Jerusalem are built but too big to bundle yet),
  each street piece scored for shade from יער עירוני דיגיטלי trees and CHMv2
  canopy heights. ShadeMap is left for later, as a map layer. See
  [6. Shade routing](06-shade-routing.markdown).
- **Tree photos**: users are asked to photograph trees, with as little friction
  as possible.

Limits for the first version: a web app (a React Native app may follow), partial
data, a pilot in one tree-rich city such as Givatayim, and the incentive
mechanism is still being designed.

## Open decisions

- None right now.

## Decided

- **Passkey implementation** (November 2026): Supabase Auth passkeys
  (experimental in supabase-js), with an emailed link or code to sign up and to
  recover. See [3. Passkey sign-in](03-passkeys.markdown).
- **Map library and tiles** (November 2026): **MapLibre GL JS** (`maplibre-gl`,
  BSD licence) with OpenStreetMap vector tiles from **OpenFreeMap**
  (`tiles.openfreemap.org`, free, no key, OpenMapTiles schema with Hebrew,
  Arabic and English names; the label glyphs are our own, see The map above).
  The style is built in code from the `--map-*` tokens, so it is fully custom.
  Hebrew and Arabic labels use MapLibre's right-to-left text plugin, loaded from
  unpkg the first time one is drawn. The map component is `client/features/map/`
  (`<MapView />`); its overlay API for routes and markers is described in its
  `index.ts`.
- **Phone app map** (November 2026): **MapLibre Native** through
  `@maplibre/maplibre-react-native`, drawing the same style as the web map
  (`client/features/map/style.ts`) rather than Apple Maps or Google Maps, so the
  palette and the labels match. See [mobile/README.md](../mobile/README.md).
- **Routing engine** (November 2026): our own small router on Workers over a
  precomputed street graph of the pilot city, scored for shade. See Technology
  above and [6. Shade routing](06-shade-routing.markdown).
- **Small moments on the walk** (December 2026, mid-course review): under the
  time left, navigation shows one short line at a time, nearest thing first:
  "עוד 100 מ׳ לעץ הבא" within 300 m of the next tree on the route, "כמעט שם" on
  the last 150 m, a kilometre walked, halfway (on walks of 800 m or more), then
  the trees checked on this walk. Nothing about shade there: that is the
  summary's. The rules are `client/features/routes/moments.ts`, shared by the
  web and both phone apps.
- **Challenges for mapped areas** (December 2026, mid-course review): where at
  least 80% of the 20 or more trees within 400 m of the start have a settled
  check, the free-walk setup offers "מבט שני" (check again trees whose last
  check is over 90 days old, up to 3) and "גיוון" (trees of up to 5 different
  genera in the area this month), with the person's progress this month.
  `GET /api/challenges/area` (logged in), worked out in
  `server/lib/areaChallenges.ts`; the area's numbers are in
  `shared/schemas/areaChallenge.ts`.
