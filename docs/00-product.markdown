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

| #   | Screen       | Hebrew       | Route               | Figma node |
| --- | ------------ | ------------ | ------------------- | ---------- |
| 1   | Home (map)   | בית          | `/`                 | `100:36`   |
| 2   | Free walk    | הליכה חופשית | `/walk`             | `100:74`   |
| 3   | Choose route | בחירת מסלול  | `/route`            | `100:112`  |
| 4   | Navigation   | ניווט        | `/navigate`         | `100:141`  |
| 4a  | Report       | דיווח        | `/navigate/report`  | `100:181`  |
| 5   | Stop here    | עצרו כאן     | `/navigate/stop`    | `100:223`  |
| 6   | Photograph   | צילום        | `/navigate/capture` | `100:255`  |
| 7   | Match        | התאמה        | `/navigate/match`   | `100:275`  |
| 8   | Summary      | סיכום        | `/summary`          | `100:297`  |
| 9   | Collection   | אוסף ופרופיל | `/collection`       | `100:321`  |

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
- Check every screen in all three languages. The starter kit's own pages
  (sign-in, events, demos) are still in English only.

### Phone and desktop layouts

- **Phone** (the wireframes): the map fills the screen. Floating pill controls
  sit on top, and everything else is a bottom sheet.
- **Desktop**: laid out like Google Maps. A narrow rail on the start side (menu,
  collection, recents), a floating search-and-results panel next to it, filter
  chips along the top (shade, parks, water fountains, benches), and the map
  controls (my location, zoom, layers) in the bottom corner. "Start" is the
  right side in Hebrew and Arabic and the left in English, so the whole layout
  mirrors.
- Desktop is for exploring and planning; turn-by-turn stays on phones.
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
  - Route choice draws the routes on the map: the chosen one yellow, the others
    green; tapping one chooses it. Over the chosen one's yellow, each sunny
    stretch (a run of pieces less than half shaded, 20 m or longer) is amber, so
    a high share of shade cannot hide one long stretch in the sun; a key under
    the cards gives the longest one. Navigation draws what is left of the walk
    the same way (`routeLines` and `walkLines` in
    `client/features/routes/lines.ts`).
  - The summary's shade is the walk actually taken, not the plan: each location
    fix on the walk, snapped to the route, adds the metres since the last and,
    along the route, their shade (`client/features/walks/walkShade.ts`). Under
    it, the planned route's share, and when part of the walk was off the route
    (no shade data there), how much of it the figure covers. The web keeps it in
    the walk on the device and sends the walked share to `POST /api/walks`; the
    iPhone's walk card shows the same.
  - The short route (המסלול הקצר) is for comparison only, not a choice: no card,
    but a thin grey line under the others (`--map-reference`) and one line under
    the cards against the chosen route, such as "המסלול הקצר לשם השוואה: 4 דק׳
    מהר יותר, 17% פחות צל" (the shade in percentage points). The shady routes
    stay the ones to pick. When it is the only route found, it stays a choice
    (`client/features/routes/reference.ts`).
- The rail, the app menu and the round map buttons are in
  `client/features/map/chrome.tsx`. The app menu (the rail's menu button on
  desktop, the profile button on phones) holds the pseudonymous username, the
  collection, adding a passkey, the theme, the language and signing in or out.
- The starter kit's own pages (`/design`, `/events`, `/demos`, `/components`)
  keep a header and footer (`client/pages/Layout.tsx`), restyled as a floating
  bar with the same app menu.

### Light and dark

- The app has a light and a dark theme, for the UI and the map together. The
  setting is in the app menu: **System** (the default: follow the computer),
  **Light** or **Dark**. It is kept on the device in `localStorage`
  (`greenpath.theme`); nothing is sent anywhere.
- `client/lib/theme.ts` turns the setting into `<html data-theme="light">` or
  `"dark"` (and keeps it up to date when the computer switches, under System). A
  small script in `client/index.html` does the same before the app loads, so a
  dark page never flashes white.
- `client/styles/tokens.css` holds every dark value under
  `:root[data-theme="dark"]`: the UI colours (derived from the brand palette,
  with text at WCAG AA contrast or better) and the `--map-*` tokens. The map
  subscribes to the theme and rebuilds its style from the tokens, so choosing
  Light gives a fully light app on a dark-mode computer, and the other way
  round.
- The camera screen is always dark, whatever the theme.

### The map: the final design in Figma

The base map follows the final map designs on Figma's "שפה גרפית" page (Section
1, "מפה · גרסאות סופיות · בהירה", frames 723:6740 and around): the city's blocks
are green, the streets white with no casing, buildings a paler green, and the
street trees dark crowns (irregular polygons) with pale notches and their shadow
beside them. Dark mode is the dark variant next to it (736:297), with light
labels.

| Map layer     | Light                     | Dark      |
| ------------- | ------------------------- | --------- |
| Land (blocks) | `#AFCBAF`                 | `#3F4F3F` |
| Parks         | `#9FC29E`, edge `#80AF80` | `#4E654D` |
| Buildings     | `#BDD5BC`                 | `#677E66` |
| Streets       | `#F5F5F5`                 | `#91A890` |
| Tree crowns   | `#76956E`                 | `#BED9B7` |
| Tree shadows  | `#93B892`                 | `#98B097` |
| Water         | `--color-sky` `#D9E7FF`   | `#24406B` |
| Labels        | `--color-text` brown      | `#F5F5F5` |

Streets keep the Figma's four widths (main 7.5, residential 4.6, service 2.2,
footpaths 1.6 px at zoom 15) and grow to scale as the map zooms in. The trees'
shadows fall where the sun puts them at the hour the building shadows show
(`treeShadowAt` in `client/features/map/shadows.ts`), and go away at night or
with the shadows filter. The crowns are plain, as Ready for dev draws them;
their icons are drawn by `scripts/map-icons.py` into `client/public/map/`. Over
the drawn map lies Ready for dev's "Noise & Texture" grain
(`client/public/map/paper-grain.png`, black at 33% in overlay blend; the garden
has it too), in place of the old land speckles. The Figma's faint yellow grid
and the hatching in parks are not drawn.

The values are the `--map-*` tokens in `client/styles/tokens.css`. The map style
(`client/features/map/style.ts`) reads them while the app runs and rebuilds
itself when the app's theme switches between light and dark (see Light and dark
above), so the map and the UI stay in the same palette. Labels are in the app's
language where OpenStreetMap has the name in it (`name:he`, `name:ar`,
`name:en`), else the local name. Points of interest stay few: trees, parks,
water fountains and benches come before shops.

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

### The map in 3D

Shade comes from height and the sun's angle, so the map can also stand up. A
2D/3D button beside "my location" (the web's `View3DButton` in
`client/features/map/chrome.tsx`; a row in the phone's glass capsule,
`mobile/src/components/MapControls.tsx`) shows the letters of the view it
switches to, as Apple Maps does, and the choice is kept on the device
(`client/features/map/view3d.ts`). Turn-by-turn tilts on its own. 2D stays the
Figma's flat map; the Figma frames are flat, and screenshots of the 3D web view
are beside them for review ("מפה · תלת־ממד · לבדיקה", section 791:27).

- **Tilt.** 3D tilts to 55°; a person can tilt up to 60° and turn the map (on
  the web: right-drag or Ctrl-drag; on phones: two fingers). 2D lies flat,
  facing north, and cannot be tilted (`PITCH_3D`, `MAX_PITCH`).
- **Buildings.** `fill-extrusion` from OpenFreeMap's `render_height` and
  `render_min_height` (OSM's height, or its levels, or a default; `hide_3d`
  outlines are left out), in the 2D buildings' colour, rising from zoom 14
  to 15. The building shadows stay on the ground under them.
- **Light.** The style's `light` is the sun of the hour the shadows show
  (`sunLight` in `client/features/map/shadows.ts`): azimuth the sun's bearing,
  polar angle its distance from straight up, anchored to the map. So the walls
  facing the sun are lit and those facing the drawn shadows are dark. The sun is
  kept between 25° and 65° from the zenith (at a July noon it is nearly
  overhead, and every wall would be the same dark); with no hour (night) it is
  the sun at 10:00.
- **Trees.** Each tree a crown on a trunk (`client/features/map/canopies.ts`): a
  nine-cornered disc whose corners wobble by the tree's id, as the flat crowns'
  four shapes do, from 40% of the tree's height to the top, its radius from the
  crown's area (1.5 to 9 m); a thin trunk below in the markers' brown. The tree
  tiles have a `height` field, but in December 2026 only Jerusalem's surveyed
  trees fill it (about a quarter of the trees there; none in Givatayim, Tel Aviv
  or Haifa), while most trees have a crown area. So a missing height is guessed
  from the crown: 2 m of trunk plus the crown's width, 4 to 14 m (`treeHeight`);
  with neither, 6 m and 20 m². Real heights would need a source that has them (a
  city's own survey, or a canopy height model) in `scripts/country/trees.ts` and
  new tiles. MapLibre extrudes only polygons, so the device builds the trees:
  the web from the tree tiles it has loaded, the phone from the crowns it has
  drawn (native MapLibre finds only drawn features), as the shadows are cast.

Terrain (hills) is left out. It would take a raster-DEM tile source in Terrarium
or Mapbox encoding: tiles made from the Copernicus GLO-30 heights routing
already reads (docs/06-shade-routing.markdown), served beside the tree tiles, or
a free keyless source such as AWS Terrain Tiles. Then the style's `terrain`
(with an exaggeration of 1 or so), a `hillshade` layer in the land's greens, and
the 3D view only, since a flat 2D map gains little from it. The building shadows
would also have to fall on the slope rather than flat ground: `castShadow`
assumes flat ground, and so does routing's shade. Hills matter in Jerusalem and
Haifa, much less on the coastal plain.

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
  palette, the dark map and the labels match. See
  [mobile/README.md](../mobile/README.md).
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
