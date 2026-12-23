# 6. Shade routing and tree data

How GreenPath finds shaded walking routes, where the tree and shade data come
from, and why it is built this way. Status: **approved and built**
(November 2026) for the Givatayim pilot; building shadows added in December
2026, for the four bundled cities.

## What the feature needs

- `POST /api/routes`: two to four walking routes, shadiest first, either **to a
  destination** or as a **free walk** of a chosen length (steps, distance or
  time) that starts and ends where you are.
- `GET /api/trees?bbox=`: the street trees in the map view.
- It all runs on Cloudflare Workers: no file system, no native packages, about
  10ms of CPU per request on the free plan (the paid plan allows far more).
  Anything heavy has to be precomputed or done somewhere else.
- The pilot is one city. **Givatayim** (about 3.2 km², a few hundred streets) is
  the proposed one.

## The data sources today (checked November 2026)

### יער עירוני דיגיטלי (Digital Urban Forest, יע"ד)

- Run by הסדנא לידע ציבורי together with דרך צל. The viewer is at
  https://app.digital-forest.org.il/. The open data is in the CKAN catalogue
  **Open Tree Base**: https://opentreebase.datacity.org.il/.
- The dataset to use is `trees_processed` ("עצים - מעובד"), one national file:
  - CSV:
    `https://s3.eu-west-2.wasabisys.com/opentreebase-public/processed/trees/trees.csv`
    (**1.6 GB**, last modified 1 April 2025)
  - GeoJSON: `.../processed/trees/trees.geojson`
- **Licence: ODbL** (Open Database Licence). We must credit the source, and a
  database we derive from it (our tree table and shade scores) has to be offered
  under ODbL as well. OpenStreetMap is ODbL too, so this fits.
- There is **no API with filters**: no bbox query, no per-city files, no tiles
  (the CKAN datastore is off). We download the file once and keep only the pilot
  city.
- Useful columns (from the CSV header): `location-x`/`location-y` (WGS84
  longitude and latitude), `meta-tree-id` (an Open Location Code, under 1 m),
  `attributes-species-clean-he`/`-en`, `attributes-genus`, `attributes-height`,
  `attributes-canopy-diameter`, `attributes-canopy-area`,
  `attributes-bark-diameter`, `muni_code`, `muni_name`, `road_name`,
  `meta-source`, `meta-date`.
- The rows come from two kinds of source: municipal tree surveys (with species,
  height and canopy size), and trees detected from the national canopy map (MAPI
  canopies, filtered to 4 to 200 m², turned into a point). Cities without a
  survey still have the canopy-detected trees, without species. Whether
  Givatayim has a municipal survey in the file can only be told by reading the
  file; that is the first step of the build.
- There is also `canopies_processed`, the canopy polygons as GeoJSON (ODbL).

### CHMv2 (Meta and WRI canopy height maps, version 2)

- A global canopy-height raster at about 1.2 m, from satellite imagery.
- **Licence: CC BY 4.0** (on the AWS Open Data Registry,
  https://registry.opendata.aws/dataforgood-fb-forestsv2/). Credit Meta and WRI.
- Delivered as Cloud-Optimised GeoTIFFs on AWS S3 (no key needed). A repackaging
  with an index is on Source Coop (https://source.coop/tge-labs/meta-chm-v2).
  Givatayim fits in one or two tiles; we read only the window we need.
- What it adds: it sees trees the street-tree data misses (private gardens,
  courtyards that shade the pavement, parks) and gives a height, which tells a
  shady tree from a bush.
- Reading GeoTIFF needs a decoder, so this is done in the offline script, not on
  Workers.

### Copernicus DEM GLO-30 (heights)

- A global elevation model at 1 arc second (about 30 m), float32 metres above
  sea level, from the TanDEM-X radar mission.
- **Licence**: free to use, including commercially, with the credit "© DLR e.V.
  2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under
  COPERNICUS by the European Union and ESA; all rights reserved".
- One Cloud-Optimised GeoTIFF per 1° × 1° cell on AWS S3, no key needed
  (https://registry.opendata.aws/copernicus-dem/). Givatayim, Ramat Gan and
  Netanya are in `N32_00_E034_00`, Acre in `N32_00_E035_00`.
- It is a **surface** model: in a city, its pixels mix streets with roofs and
  tree crowns. The build works around that (see
  [Height per street corner](#height-per-street-corner)).

### ShadeMap

- https://shademap.app/about/. A **browser-side JavaScript library**
  (`mapbox-gl-shadow-simulator` for MapLibre/Mapbox, `leaflet-shadow-simulator`)
  that simulates the shadows of **buildings and terrain** for a time of day. It
  does not model trees.
- Pricing is per "external map load": Learn (personal projects), Ship (1,000
  loads a month) and Scale (unlimited). It is **free on localhost**; a key for a
  real domain comes by email after a form. The prices were not on the page as
  text, and the commercial terms are not published: ask them.
- It is not a server API, so it cannot score streets on Workers. It is a good
  fit later as a **map layer** (the map-shell session's map) that shows building
  shadows at the current hour.

### OpenStreetMap

- The walkable street network:
  `highway=footway|path|pedestrian|living_street|residential|...`, sidewalks,
  crossings. Fetched for the pilot area with the public Overpass API (no key).
  ODbL: show "© OpenStreetMap contributors".
- Buildings are in OSM too, with heights on a few of them: see
  [Building shadows](#building-shadows), which uses them without ShadeMap.

## The routing engine options

| Option                                                            | Shade cost?                                                         | Runs where                                            | Cost and effort                                                | Verdict                                      |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------- |
| **OSRM** self-hosted                                              | Only by baking it into a Lua profile and rebuilding                 | A server or container, not Workers                    | A VM ($5-20/month), rebuild on every data change               | No: rigid, and alternatives are poor on foot |
| **Valhalla** self-hosted                                          | Needs C++ changes for a new costing                                 | A server                                              | A VM, more work                                                | No                                           |
| **GraphHopper** self-hosted                                       | Yes: a custom model can weigh a custom edge value (as in Nantes)    | A Java server with ~1-2 GB RAM                        | A VM, Java, a custom import step                               | Later, if we outgrow one city                |
| **GraphHopper Directions API** (hosted)                           | Partly: a `custom_model` can lower priority inside polygons we send | Their cloud                                           | Free tier is non-commercial, ~500 requests/day; paid from ~€69 | No: polygons of shade per request are clumsy |
| **Stadia / other hosted Valhalla**                                | No shade costing                                                    | Their cloud                                           | Pay per request                                                | No                                           |
| **Our own small router on a precomputed graph** (pilot city only) | Yes: shade is just part of the edge weight                          | **On Workers**, the graph bundled with the code or KV | No servers, no keys, no runtime library                        | **Recommended**                              |

## The architecture

```
 offline, run by hand: npm run pilot:build  (scripts/pilot/build.ts, Node)
 ┌──────────────────────────────────────────────────────────────────────┐
 │ Overpass (OSM ways) ───┐                                             │
 │ יע"ד trees.csv ────────┼─► every street piece ─► shade score 0 to 1  │
 │ CHMv2 (HTTP ranges) ───┘   between OSM nodes                         │
 │ Copernicus GLO-30 (HTTP ranges) ─► a height for every OSM node       │
 │                                                                      │
 │ per city in shared/cities.ts:                                        │
 │   server/data/<city>-graph.json   nodes, edges, shade, heights       │
 │   server/data/<city>-trees.json   trees for /api/trees               │
 │   server/data/cities.json         every city's boundary and sizes    │
 │   supabase/seed-trees/<city>.sql  the trees, for the table           │
 └──────────────────────────────────────────────────────────────────────┘
                     │ committed, credited (ODbL, CC BY)
                     ▼
 Workers: POST /api/routes ─► A* on the in-memory graph of the point's city
          GET /api/trees   ─► a grid index over that city's bundled trees
          GET /api/cities  ─► the supported cities (server/routes/cities.ts)
```

Downloads are cached in `scripts/pilot/.cache/` (git-ignored). The national tree
CSV has to be there first:

```bash
curl -o scripts/pilot/.cache/trees.csv https://s3.eu-west-2.wasabisys.com/opentreebase-public/processed/trees/trees.csv
```

```bash
npm run pilot:build                 # every city
npm run pilot:build -- netanya      # one city
```

Later runs are offline and take seconds. A first run is slow because of the
street download: OSM streets come from the public Overpass servers in tiles of
0.02° (about 2 km), and in November 2026 those servers failed most requests, so
each tile took a few minutes of retries. Ramat Gan took 1.6 hours, Jerusalem
2.7. Each tile is cached as it arrives, so a stopped build picks up where it
was. (A faster way, if it is ever needed: cut the cities from Geofabrik's Israel
extract, 122 MB, with a PBF reader as a dev dependency.)

The build keeps only the streets within 300 m of the city's OSM boundary and the
trees within 150 m of it. `--bbox-only` keeps everything in the city's box
instead, which is how Givatayim was first built (so the old file is
reproducible); clipped, Givatayim has 9,911 trees instead of 15,335.

The destination search's street list comes from the same OSM download:

```bash
npm run pilot:places
```

It writes `client/features/places/places.json`, with, for each bundled city:

- one point per street name, in Hebrew, English and Arabic where OSM has them;
- every OSM house number (`addr:street` and `addr:housenumber`). A number the
  map lacks is placed between its neighbours on the same side of the street,
  when they are at most 20 apart;
- landmarks: named stations, malls, the city hall, squares, parks, schools,
  museums and the like, and the few in `scripts/pilot/landmarks.json` that OSM
  lacks or keeps outside the city. Each of those is placed where two streets
  meet.

Addresses and landmarks come from Overpass on the first run and are cached as
`places-osm.json` next to the city's `osm.json`. Coordinates typed into the
search ("32.0712, 34.8105") go to that point, named by the house or landmark
there.

The browser loads the file the first time someone types (about 140 KB
compressed), and searches on the device, so nothing typed leaves it. Run it
again after building or adding a city. OSM's house numbers are sparse in places
(Acre has few), so this is a stopgap until search moves to a server geocoder for
the whole country.

### Shade score per street piece

Each piece of street between two OSM nodes is sampled every 2 m. On a road, the
samples are on the pavements, 4 m to either side of the centre line; on a
footpath, on the line itself. A sample is shaded when either:

- it is inside the crown of a tree from יער עירוני דיגיטלי: a circle of the
  tree's canopy area (or canopy diameter), else 2.5 m, at most 10 m, or
- CHMv2 says the canopy there is at least 3 m tall.

`shade` = shaded samples / all samples. This is the "trees only" score, the same
at every hour. Where a city has them, the graph also has a score per hour with
building shadows; see [Building shadows](#building-shadows).

**Reading CHMv2.** There is one Cloud-Optimised GeoTIFF per zoom-10 Web Mercator
tile, named by its quadkey (Givatayim is in `1221122233` and `1221122232`):
32768 × 32768 pixels of about 1.2 m, 8-bit heights in metres. The script uses
`geotiff` (a dev dependency, never shipped to the browser or Workers) to read
only the window over the pilot area with HTTP range requests, checks each tile's
origin against its quadkey so the pixels line up, and caches the window in
`scripts/pilot/.cache/chm/`.

### Height per street corner

Every graph node gets a height above sea level, so routes can avoid (or seek)
climbs. The build reads the GLO-30 window over the city like CHMv2's, caches it
in `scripts/pilot/.cache/dem/`, and then, per node:

1. takes the **lowest** of five bilinear samples: the node itself and four
   points 12 m around it. Streets are the low ground between buildings, so this
   keeps most roofs and crowns out;
2. **smooths along the streets**: 12 passes in which each node moves halfway to
   the weighted mean of the nodes within 80 m along its streets. That removes
   the bumps a 30 m surface model still has; real hills are much longer and
   stay.

The settings were picked on Givatayim. With light smoothing (4 passes over 25
m), the walk from Borochov junction to Givatayim park, 3 to 4 m higher, came out
as 29 to 33 m climbed; with these settings, 21 to 22 m. Over all its streets,
the height change per km fell from 17.8 m to 11.2 m. The streets come out at
5-81 m in Givatayim, 2-80 m in Ramat Gan, 0-23 m in Acre and 0-51 m in Netanya
(the coastal cliff). Heights are written to the graph as `elevation`, in
decimetres, each node's as the change from the node before; that adds about 6%
to a graph's gzipped size.

### The router

- Each city's graph is bundled into the Worker as its own chunk, imported and
  parsed the first time a request needs that city, then kept for the instance. A
  point belongs to the city it is in, or to a city whose streets reach it (300 m
  past the boundary). The sizes and timings per city are in
  [Cities and the Worker's limits](#cities-and-the-workers-limits).
- Edge weight: `hillLength × (1 + β × (1 − shade)) × penalty`. β = 0 is the
  shortest route; higher β trades distance for shade. `hillLength` is the length
  as the legs feel it, and depends on which way the piece is walked. It follows
  the request's `hills`:
  - `avoid` (the default): every **metre climbed counts as 10 m** on the flat
    (about Naismith's rule, a bit more for the heat), and a descent steeper than
    8% costs 4 m per metre dropped beyond that grade (knees, steps). The hill
    part is inside the shade factor, so a climb in the sun costs more than one
    in the shade.
  - `seek`, for a workout: a slope, up or down, counts for `1 − 8 × grade` of
    its length, but never less than 40% of it.
  - `ignore`: the city is flat (the old behaviour).
  - `gentle`, **step-free**, for strollers, walkers and older people: as
    `avoid`, and a stretch steeper than 5% (`GENTLE_MAX_GRADE`, up or down,
    measured over at least 10 m) counts 6 times its length, stairs 50 times
    (taken only when nothing else gets there), and a piece with a bench on it
    85% of its length, so the way passes places to rest. See
    [Stairs and benches](#stairs-and-benches) below.
- A*, guided by the straight-line distance, is exact because no street costs
  less than its length; when seeking hills the guide is scaled by 0.4, and on
  step-free routes by 0.85, the least a street can cost per metre.
- **To a destination**: run with β = 0, 1, 3 and 8, drop near-duplicates (over
  85% shared length). When that leaves one route, make its streets 1.6× dearer
  and look again. Routes are sorted by shade share, shadiest first, and labelled
  shadiest, balanced or fastest. About **2 ms** a request.
- **Free walk**: turn the target into metres (steps × 0.75 m, minutes × 80
  m/min). Six triangles, one per direction: out to a corner, across to a second
  corner 60° on, and home, with walked streets made 4× dearer so the way back is
  different. A triangle off by more than 20% is resized once. Up to three loops
  are returned, shadiest first. **3 to 7 ms** a request.
- **מסלול הגילוי**: each loop also gets `treesToVerify`, the trees within 15 m
  whose species the data names and that nobody has settled yet (a check answered
  same, different or no tree; "not sure" leaves a tree waiting), and
  `treesForChallenge`, those of this month's challenge species. One query to
  `tree_verifications` per free walk; if it fails, the counts are left out. The
  loop after the first that passes the most such trees goes last, where the
  choice screen names it מסלול הגילוי ("עובר ליד 5 עצים לאימות · נחשב לאתגר").
  When none passes any, the order and the words are as before. Outside the
  bundled cities the routing service finds the loops and, since only it holds
  the country's trees (`trees.bin`), lists the checkable trees near each one
  (`checkable`, by route id); the Worker then reads `tree_verifications` and
  picks מסלול הגילוי exactly as above, and drops the list from its answer. A
  service without `trees.bin` sends no list, and its loops come back without the
  counts. See
  [7. Shade routing for the whole country](07-country-routing.markdown).
- Each route has a GeoJSON LineString, distance, time (at 1.33 m/s), shade share
  (length-weighted), shade per piece of the line, the number of trees within 15
  m, and `ascent_m` / `descent_m`: the metres climbed and descended. Changes are
  counted only once they add up to 0.5 m, so the model's leftover noise is not.
- The route screen shows the climb on each option ("עלייה 24 מ׳ · ירידה 10 מ׳",
  or "כמעט בלי עליות" under 3 m), and a switch above them for fewer climbs (the
  default) or more (`/route?...&hills=seek`).
- Step-free routes also carry `stairs_m`, `steep_m` and `benches`, and the route
  screen says "בלי מדרגות · 3 ספסלים בדרך · בלי קטעים תלולים" in place of the
  climb. The switch has a third choice, "בלי מדרגות" (`hills=gentle`), on the
  web and on the phone.
- On Givatayim's hill, avoiding climbs changes few routes: most of the climbing
  between two points on the hill cannot be avoided, because the streets go over
  it. It does drop needless ups and downs. Seeking climbs roughly doubles them
  (from the top of the hill east: 11 m avoiding, 23 m seeking).
- Points snap to the nearest graph node of their city within 300 m. A point
  outside every bundled city is an `outside_pilot_area` error (422), which the
  screens show, naming the cities that work.
- A search reuses one set of working arrays per graph and clears only the nodes
  it reached (`server/lib/routing/search.ts`), so its cost depends on the walk,
  not on the size of the graph. On a test graph of 3.2 million nodes
  (Jerusalem's, 20 times over), a 1 to 3 km route took 3.4 ms and a free walk
  3.1 ms (median), against 9.5 ms and 58.5 ms when every search allocated arrays
  the size of the graph. `server/lib/routing/packed.ts` writes and reads the
  graph as one binary file of 32-bit integers, read as typed-array views with no
  parsing, for the country-wide graph in
  [7. Shade routing for the whole country](07-country-routing.markdown).
- Answers are kept in memory per Worker instance (200 of them, keyed by the
  request rounded to about 10 m). The CPU per request fits the free plan's 10
  ms; if it ever stops fitting, the ways out are the paid plan, fewer variants,
  or the Cache API.

### Stairs and benches

Each street piece has one more byte, `access` in the graph (`RawGraph.access` in
`server/lib/routing/graph.ts`, and a last section of the packed file): bit 0
says it is stairs (OSM `highway=steps`), the bits above it count the benches
(`amenity=bench`) whose nearest piece it is, within 20 m, so every bench counts
once and a route can add them up. `scripts/pilot/access.ts` works them out for
both builds: the city build reads the benches from Overpass (cached as
`benches.json` beside the streets), the country build from the same extract as
the fountains and benches of the map's tiles (`scripts/country/amenities.ts`).

Step-free routes also hear from people at the trees by the way: access phrases
("roots lift the pavement", "bench in the shade here"; see
[Access phrases](08-tree-contributions.markdown#access-phrases)). For a
step-free request the Worker reads the phrases in a box around the walk from
`tree_access_notes` (`server/lib/routing/access-notes.ts`). Those that enough
people confirmed mark the street piece nearest their tree, within 20 m: a
barrier makes it 6 times dearer, a shaded bench 85% of its length, never less
(`accessMarks` in `server/lib/routing/access.ts`, `accessFactor` in
`router.ts`). Every phrase by the way, confirmed or not, comes back on the route
as `access_notes`, a warning on the stretch next to its tree. Outside the
bundled cities the Worker sends the confirmed ones to the routing service with
the request (`access`, at most 200); a service older than this ignores them and
routes as before, and the warnings still come from the Worker. Both answer
caches key step-free answers on the phrases too, so a new confirmation is heard
at once. If the table cannot be read, the routes come back without
`access_notes`.

Graphs built before it have no `access`: there step-free routes keep away only
from steep stretches, answer without `stairs_m` and `benches`, and the route
screen says so ("באזור הזה עוד אין לנו נתונים על מדרגות וספסלים..."). The
bundled cities' graphs need `npm run pilot:build` again to get them, and the
country graph `npm run country:build`.

### Trees API

- `GET /api/trees?bbox=minLng,minLat,maxLng,maxLat` (at most 0.02° a side, about
  2 km) returns up to 2,000 trees, from the bundled `<city>-trees.json` of every
  city the box touches, with a one-hour cache header. No database is needed.
- The same trees go in a `trees` table
  (`supabase/migrations/20261125130000_trees.sql`), so reports and verifications
  can refer to a tree by its יע"ד id. The build writes them as
  `supabase/seed-trees/<city>.sql`; those files are large (65 MB for six
  cities), so they are git-ignored and loaded by hand, for example
  `psql "$DATABASE_URL" -f supabase/seed-trees/givatayim.sql`.

### What the data showed

- **Givatayim has no municipal tree survey** in the national file. Its 7,061
  trees all come from the national canopy map (detected from the air, with a
  canopy area but no species). Species come only from the Tel Aviv survey rows
  at the city's edge. That makes the app's tree verification more valuable here,
  not less.
- **CHMv2 and the canopy map disagree a lot on small street trees.** Only 16% of
  canopy-map tree points have CHMv2 canopy of 3 m or more right under them (46%
  within 3 pixels). The alignment was checked: shifting the raster makes the
  agreement worse. So the score takes the union of the two: each catches trees
  the other misses.

### What stays out of the first version

- Building shadows outside the bundled cities (see
  [Building shadows](#building-shadows)), and ShadeMap on the map.
- Tel Aviv-Yafo and Jerusalem in the deployed app (see below).
- Turn-by-turn instructions (the navigation screen is another piece of work).
- Drawing routes on the real map. The route screen draws a simple SVG sketch
  (`client/features/routes/RouteSketch.tsx`) until the shared map component
  lands.

## Building shadows

Built December 2026, for the four bundled cities. A street in the shadow of a
block of flats is as cool as one under a tree, and in the morning and evening
there is a lot more of it. The tree data cannot give it: CHMv2 is a canopy
model, which masks buildings out, and the canopy map only has trees. So we work
the shadows out ourselves from building footprints and heights, for a few hours
of a summer day, and route on the hour of the walk. ShadeMap stays optional, at
most for drawing shadows on the map.

### Which building heights (checked 2 December 2026)

Counted in the municipal boxes of `shared/cities.ts`, from the Geofabrik extract
of 1 December 2026 (`scripts/pilot/buildings.ts`) and Overture's release
2026-11-18.0 (with DuckDB over its GeoParquet on S3):

| Town          | OSM buildings | With `height` | With `building:levels` | Neither | Overture buildings | Overture with a height |
| ------------- | ------------- | ------------- | ---------------------- | ------- | ------------------ | ---------------------- |
| Tel Aviv-Yafo | 49,849        | 488 (1.0%)    | 5,415 (10.9%)          | 88%     | 58,327             | 485 (all from OSM)     |
| Jerusalem     | 69,225        | 182 (0.3%)    | 693 (1.0%)             | 99%     | 96,940             | 180 (all from OSM)     |
| Givatayim     | 4,290         | 38 (0.9%)     | 378 (8.8%)             | 90%     | 4,667              | 36 (all from OSM)      |
| Netanya       | 13,534        | 131 (1.0%)    | 843 (6.2%)             | 93%     | 21,969             | 131 (all from OSM)     |
| Ramat Gan     | 21,104        | 207 (1.0%)    | 2,146 (10.2%)          | 89%     | -                  | -                      |
| Acre          | 2,874         | 18 (0.6%)     | 6 (0.2%)               | 99%     | -                  | -                      |

(Overture's Jerusalem box was a little bigger than the city's.)

- **OpenStreetMap**: footprints are good in every town; heights are rare. One
  building in a hundred has `height`, one in ten at most `building:levels`.
  ODbL, like the street graph, and already in the extract the country build
  reads.
- **Overture Maps** buildings are, in Israel, OSM's plus Microsoft's
  machine-learned footprints, and only OSM's carry a height (`height`,
  `num_floors`). It adds footprints OSM lacks (+62% in Netanya, +25% in
  Jerusalem, +9% in Givatayim), but no heights.
- **Tel Aviv-Yafo's municipal GIS** has a buildings layer (layer 513 of
  `gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer`) with a roof
  height for **96%** of its 45,757 buildings (`gova_simplex_2019`, also
  `max_height` above sea level, `ms_komot` storeys and the mean and highest
  surface-model height). The best data for Tel Aviv, but only Tel Aviv, and its
  terms of use have to be checked before we copy it.
- **Survey of Israel / govmap** shows 3D buildings, but we found no open
  download or licence for them.
- **From a surface model**: CHMv2 masks buildings; Copernicus GLO-30 is 30 m,
  far too coarse for one building. Global estimates exist: GHSL's GHS-BUILT-H
  (an average building height per 100 m cell, CC BY 4.0) and 3D-GloBFP (a height
  per footprint for 2020, CC BY 4.0, Microsoft footprints). Either would beat a
  flat default for the buildings OSM has no height for.

**Recommended:** OSM footprints, with the height from, in order:

1. `height` (metres; "12 m", "40'" are understood);
2. `building:levels` × 3 m, plus half a storey per `roof:levels`;
3. a default by the `building` value (`DEFAULT_HEIGHT_M` in
   `scripts/pilot/buildings.ts`): 12 m for `apartments`/`residential` (flats of
   three or four storeys, the common case), 6 m for houses, 9 m for schools and
   offices, 3 m for sheds and garages, and **9 m for `building=yes`**, most of
   them.

Next steps, in order of value: Tel Aviv's layer when Tel Aviv is routed (after
checking its terms); GHS-BUILT-H or 3D-GloBFP in place of the flat default; and
Overture's extra footprints, with a default height, where OSM has none.

### The model

- **When**: six clock hours, `SUN_HOURS` in `shared/sun.ts`: 8, 10, 12, 14, 16
  and 18, Israel summer time, on 15 July (the middle of the hot season). The
  sun's bearing and height come from the formulas SunCalc uses. In Givatayim it
  stands at 26° at 8:00 (from the east, 80°), 75° at 12:00, 71° at 14:00 and 21°
  at 18:00 (from 283°).
- **Shadows**: each building is a block of its height on flat ground. Its shadow
  is the footprint, the footprint moved away from the sun by height ÷ tan(sun
  height), and the band every wall sweeps between them, cut at 300 m
  (`scripts/pilot/shadows.ts`). They are drawn on a 1 m grid over the city's
  area, one grid per hour; buildings up to 300 m outside it are included. A
  building's own footprint counts as shade, so arcades and passages under
  buildings are shaded.
- **Per street piece and hour**: the same samples as the trees (every 2 m, on
  both pavements of a street, on the line of a footpath). A sample is shaded at
  an hour when a tree covers it **or** a building's shadow does; the hour's
  shade is the share of shaded samples. Never less than the trees-only score.
- **Left out**: the slope of the ground (a shadow falls the same on a hill),
  roof shapes, building parts, and overhangs and awnings; and the date (the July
  shadows are used all year: winter shadows are longer, so the app under-states
  winter shade, which matters less then).

### What it does to the cities

Share of each city's street length in shade, trees only and then with buildings:

| City      | Trees only | 8:00 | 10:00 | 12:00 | 14:00 | 16:00 | 18:00 |
| --------- | ---------- | ---- | ----- | ----- | ----- | ----- | ----- |
| Givatayim | 22%        | 50%  | 34%   | 28%   | 29%   | 36%   | 55%   |
| Ramat Gan | 18%        | 39%  | 26%   | 21%   | 23%   | 29%   | 44%   |
| Acre      | 13%        | 27%  | 18%   | 16%   | 17%   | 21%   | 30%   |
| Netanya   | 8%         | 24%  | 13%   | 10%   | 10%   | 15%   | 26%   |

From Borochov junction to Givatayim park (about 2 km), the shadiest route is 38%
shaded by trees alone; with buildings it is 69% at 8:00, 45% at 12:00 and 86% at
18:00, and the fastest goes from 21% to 44%, 26% and 78%. At 8:00 the low sun
also gives four different routes to choose from instead of two.

Buildings within 300 m of each city's streets, and where their heights came
from:

| City      | Buildings | `height` | `building:levels` | Default |
| --------- | --------- | -------- | ----------------- | ------- |
| Givatayim | 9,371     | 103      | 1,153             | 8,115   |
| Ramat Gan | 26,122    | 289      | 2,734             | 23,099  |
| Acre      | 2,960     | 18       | 9                 | 2,933   |
| Netanya   | 14,849    | 131      | 938               | 13,780  |

### Building it

```bash
npm run pilot:sun -- givatayim
npm run pilot:sun -- givatayim --pbf <file.osm.pbf>
```

`scripts/pilot/sun.ts` adds the hours to a city's built graph, in about 10 s. It
reads the city's graph and trees files, the CHMv2 window (cached in
`scripts/pilot/.cache/chm/`) and, from the OSM extract of Israel
(`scripts/country/.cache/israel-and-palestine-latest.osm.pbf` by default, the
file `npm run country:build` downloads), the buildings and which street pieces
are footpaths. It works on the graph as built, so it needs neither the 1.6 GB
tree CSV nor Overpass: the trees-only part is rebuilt from the city's trees file
and CHMv2, and comes out close to the graph's own score: on average 1.7 points
apart in Givatayim, 1.1 in Ramat Gan, 0.6 in Acre and 0.4 in Netanya (the trees
file stops 150 m past the boundary, and the 9-18% of pieces that could not be
matched to today's OSM ways count as streets). `npm run pilot:build` runs it
after writing each city when the extract is there.

The graph JSON gets

```json
"sun": { "day": "07-15", "hours": [8, 10, 12, 14, 16, 18], "shade": [...] }
```

with `shade[h × edges + e]` edge e's shade at `hours[h]`, in percent. Gzipped,
the graphs grow from 90 to 115 KB (Givatayim), 294 to 395 KB (Ramat Gan), 150 to
195 KB (Acre) and 286 to 366 KB (Netanya), and the Worker from 3,636 KiB to
3,888 KiB (by `wrangler deploy --dry-run`). It was already over the free plan's
3 MB before this; the paid plan allows 10 MB. The packed graph
(`server/lib/routing/packed.ts`) carries the same as one byte per edge and hour
after its 32-bit arrays.

### Routing on the hour

- `POST /api/routes` takes `at`, when the walk starts (ISO 8601 with an offset;
  missing means now). The server takes the time of day in Israel and picks the
  nearest of the six hours (`sunHourIndex` in `shared/sun.ts`), the later on a
  tie; from 6:30 to 19:30 there is always one. Outside that, or on a graph
  without building shadows, routes use the trees-only shade.
- The answer's `shade_hour` says which hour's shadows are in the shade (8 to
  18), or is null for trees only. `Graph.shadeAt(at)` gives the router that
  hour's shade per edge (made once per hour and kept), and everything else is as
  before: the edge cost, the shade share and the shade per piece of the line all
  use it. The answer cache keys on the hour.
- The web and the phone send `at` as the time the route screen opened, rounded
  down to ten minutes (`walkTime`), so asking again a moment later hits the
  cache. On the web, `/route?...&at=2026-07-15T18:00:00+03:00` asks for another
  time. A new route during navigation is for the time then.
- Where the route screen gives a share of shade it names the hour: "86% צל
  ב־18:00", "86% ظل عند الساعة 18:00", "86% shade at 18:00"; without building
  shadows it stays "78% צל".
- Outside the bundled cities the Worker passes `at` on to the routing service,
  which does the same on the country graph. `npm run country:build` draws the
  hours for the whole country (see
  [7. Shade routing for the whole country](07-country-routing.markdown#building-shadows-for-the-country));
  until that graph is deployed the service's answers have `shade_hour: null`.

### Shadows on the map

The router's shadows are 1 m rasters drawn at build time, too heavy to serve, so
the map draws its own: the web (`client/features/map/MapView.tsx`) and the phone
(`mobile/src/map/MapView.tsx`) cast them on the device from the building
footprints and heights in the map's vector tiles (OpenFreeMap, the OpenMapTiles
`building` layer: `render_height`, `render_min_height`). The geometry is in
`client/features/map/shadows.ts`, with no browser or native code, and its tests
are next to it.

- **The shadow.** A building standing from `min` to `h` metres, with the sun at
  altitude `a`, casts its footprint moved `min / tan(a)` away from the sun,
  plus, for each wall edge (holes too), the quad from the edge to its copy moved
  `h / tan(a)`. Nothing with the sun under 2°.
- **The hour and day.** The same as routing's: 15 July (`SUN_DAY`) at the hour
  `sunHourIndex` picks for the walk, so 9:00 draws 10:00, 17:00 draws 18:00, and
  night draws nothing. The route screen draws its routes' `shade_hour` (or,
  before they arrive, the hour of its `at`; the phone's route screen now takes
  `?at=` too), so the map shows the shadows behind "49% shade at 10:00". The
  other screens draw for a walk starting now, checked every minute. Drawing
  today's sun instead would show shadows that routing does not use; drawing the
  exact minute of the walk would differ from the hour the shade share names.
- **The heights.** The tiles give 5 m to a building with neither `height` nor
  `building:levels` (most of them in Israel); the map takes routing's 9 m for
  those (`FALLBACK_HEIGHT_M`). Routing also knows the kind of building (12 m for
  apartments) and counts 3 m a floor where the tiles count 3.66 m, so the map's
  shadows are close to routing's, not the same. They are buildings only: trees
  have their own layer.
- **When.** From zoom 15, as the buildings. The web casts on MapLibre's `idle`
  (the map stopped and its tiles are in), debounced and skipped when the view
  and hour are as before; it takes the buildings from the loaded tiles
  (`querySourceFeatures`), keeping those that start within half a view of it.
  The phone casts after `onRegionDidChange` and when the map finishes drawing,
  from `queryRenderedFeatures` on the building layer. A view of Givatayim at
  zoom 17 has about 750 footprints (the tiles group them into a few dozen
  MultiPolygons by height).
- **Drawing.** A `fill-extrusion` layer 10 cm tall over the streets and under
  the buildings (which now draw over the streets), the trees and the routes. An
  extrusion, not a fill, because its opacity is the whole layer's: the pieces of
  one shadow, a building cut at a tile edge and two buildings' shadows overlap,
  and a translucent fill would darken them twice. The colour is
  `--map-building-shadow`, the green of the shade marking in the final map
  design (Figma `0o5WXuCJZgpvKmoM8FypEF`, frame 723:5958 "1 · ניווט · מלא",
  layer "צל · חד": `#5D8655`), so the shadows read as the designed shade. The
  design draws it opaque as dots between the streets; a shadow covers the street
  too, so it is drawn at 60% to keep the streets readable. The layer stays apart
  from the base map's layers, and frame 723:5832 is the map without it. At a
  height of exactly 0 MapLibre GL JS drew a blank map.
- **When.** Only while the sun is up over Givatayim (`startFilters`). The web
  has no switch for it; the phone's map menu still has "Building shadows" in
  "What to show on the map".

## Cities and the Worker's limits

Measured 29 November 2026 (with street heights; Tel Aviv-Yafo and Jerusalem on
26 November, without them), on a laptop with Node 24 (a Worker is slower; treat
the times as a lower bound). "Load" is importing, parsing and indexing a city's
files, which happens once per Worker instance per city. Route times are over 40
random routes of 1 to 3 km, and 20 free walks of 30 minutes. Next to the same
measurement without heights, the bundled cities' load, memory and route times
are within noise (memory at most 1 MB more).

| City          | Nodes   | Trees   | Graph + trees, gzipped | Load     | Memory | Route, median / max | Free walk, median / max |
| ------------- | ------- | ------- | ---------------------- | -------- | ------ | ------------------- | ----------------------- |
| Givatayim     | 7,013   | 9,911   | 88 + 125 KB            | 35 ms    | 8 MB   | 1.5 / 4.0 ms        | 1.9 / 3.9 ms            |
| Ramat Gan     | 23,182  | 27,204  | 294 + 352 KB           | 101 ms   | 24 MB  | 2.0 / 5.1 ms        | 3.2 / 7.5 ms            |
| Acre          | 12,480  | 38,891  | 150 + 405 KB           | 113 ms   | 28 MB  | 2.7 / 7.6 ms        | 3.8 / 6.1 ms            |
| Netanya       | 22,716  | 34,170  | 286 + 442 KB           | 102 ms   | 28 MB  | 2.0 / 4.7 ms        | 3.0 / 7.9 ms            |
| Tel Aviv-Yafo | 67,870  | 127,403 | 828 + 1,713 KB         | 353 ms   | 107 MB | 3.2 / 5.8 ms        | 4.6 / 10.0 ms           |
| Jerusalem     | 158,109 | 361,834 | 1,877 + 4,761 KB       | 1,073 ms | 290 MB | 5.2 / 32.2 ms       | 13.0 / 42.0 ms          |

Shade overall: Givatayim 22%, Ramat Gan 18%, Tel Aviv-Yafo 17%, Acre 13%,
Jerusalem 10%, Netanya 8%. A few random pairs in each city (2 or 3 of 40) have
no route, because the graph has small islands, such as a closed courtyard.

A Worker can be at most **3 MB gzipped on the free plan** (10 MB on the paid
one), gets **128 MB of memory**, and **10 ms of CPU** a request on the free
plan. So:

- **Four cities are bundled**: Givatayim, Ramat Gan, Acre and Netanya. The whole
  Worker is 2,402 KiB (2.46 MB) gzipped, by `wrangler deploy --dry-run`; it was
  2,354 KiB before street heights. That leaves room for about one more small
  city.
- **Tel Aviv-Yafo and Jerusalem are built but not bundled.** With them the
  Worker is 11.9 MB gzipped, over both plans' limits, and their parsed data
  needs 107 MB and 290 MB of memory. They stay in `shared/cities.ts` (so
  `npm run pilot:build` makes them) with `bundled: false`, which keeps them out
  of the app's location check and the server's city list; their files are left
  out of `FILES` in `server/lib/routing/cities.ts` and are git-ignored.
- Rebuilt with heights, Tel Aviv-Yafo and Jerusalem would grow by about 6%
  gzipped as well. Jerusalem is the city where hills matter most, which is one
  more reason for the steps below.
- **The first request for a city pays for loading it**: 35 to 115 ms of CPU for
  the bundled cities, over the free plan's 10 ms. Cloudflare lets an occasional
  request go over; if the first requests start failing, the paid plan (30 s) is
  the easy way out.

### What to do for the big cities

The plan that replaced this list, for the whole country, is in
[7. Shade routing for the whole country](07-country-routing.markdown). The
original list:

In order, each step needed only when the one before stops being enough:

1. **Smaller files.** The JSON is the bulk of the size, the load time and the
   memory. Writing the graph and trees as packed binary arrays (coordinates as
   32-bit integers, shade as a byte) and reading them straight into typed arrays
   would cut each to a fraction, with no parse step. Trees for the map need only
   a position and a size; species can come from the database.
2. **Data out of the bundle.** Put each city's files in R2 (or KV), read on
   first use. That lifts the 3 MB limit, but not the memory or the load time.
3. **Tiles instead of cities.** Cut the graph into tiles of a few kilometres,
   and load only the tiles a route passes through (a 3 km walk touches two or
   three). This is what makes Jerusalem fit in 128 MB.
4. **A routing server.** Past that, a self-hosted GraphHopper or Valhalla with
   the same shade values as a custom weight, on a small always-on machine.

Steps 1 and 2 together are probably enough for Tel Aviv-Yafo. Jerusalem needs
step 3 as well.

## Decisions (approved 25 November 2026)

1. **The architecture**: a precomputed Givatayim graph and our own router on
   Workers, instead of a routing server or a hosted API.
2. **The 1.6 GB יע"ד CSV** is downloaded once into the git-ignored cache; only
   the pilot rows are committed.
3. **CHMv2 is used** in the build script, read with the `geotiff` dev
   dependency.
4. **No keys and no paid services.** ShadeMap is left for later; it would need a
   paid key for the real domain.
5. **A `trees` table migration** in Supabase.
6. **Credits**: "© OpenStreetMap contributors, יער עירוני דיגיטלי (ODbL), CHMv2
   © Meta and WRI (CC BY 4.0)" on the route screen and in the data files.

## Sources

- Open Tree Base, trees_processed:
  https://opentreebase.datacity.org.il/dataset/trees_processed
- Digital Urban Forest on דרך צל:
  https://tzel.org.il/knowledge/יער-עירוני-דיגיטלי/
- CHMv2 on AWS: https://registry.opendata.aws/dataforgood-fb-forestsv2/
- Copernicus DEM on AWS: https://registry.opendata.aws/copernicus-dem/
- Copernicus DEM licence and credit:
  https://spacedata.copernicus.eu/collections/copernicus-digital-elevation-model
- CHMv2 announcement:
  https://ai.meta.com/blog/world-resources-institute-dino-canopy-height-maps-v2/
- ShadeMap: https://shademap.app/about/
- GraphHopper custom models:
  https://docs.graphhopper.com/openapi/custom-profiles
- Shade routing with GraphHopper in Nantes:
  https://www.openstreetmap.org/user/zorun/diary/406587
- CoolWalks (shaded routing research): https://arxiv.org/abs/2405.01225
- Overture Maps buildings: https://docs.overturemaps.org/guides/buildings
- Tel Aviv-Yafo GIS, buildings (layer 513):
  https://gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer/513
- GHS-BUILT-H (JRC):
  https://developers.google.com/earth-engine/datasets/catalog/JRC_GHSL_P2023A_GHS_BUILT_H
- 3D-GloBFP, building heights per footprint (Che et al., 2024):
  https://essd.copernicus.org/articles/16/5357/2024/
- Sun position formulas (as in SunCalc):
  https://aa.quae.nl/en/reken/zonpositie.html
