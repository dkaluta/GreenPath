# 7. Shade routing for the whole country

How GreenPath goes from four bundled pilot cities to shaded walking routes
across all of Israel proper, all of Jerusalem and the Golan Heights. Status:
**approved** (30 November 2026; see [Decisions](#decisions)). Nothing has been
bought or signed up for yet: the Workers Paid plan and the first deploy of the
container are separate steps, each confirmed before it is done.

Read [6. Shade routing](06-shade-routing.markdown) first: this builds on its
data sources, shade score, hill model and router.

## Where we are

- `npm run pilot:build -- <city>` builds one city at a time from Overpass (OSM
  streets), the national יע"ד `trees.csv` (1.6 GB, 3.07 million rows), CHMv2
  canopy heights and Copernicus GLO-30 heights.
- Four cities are bundled into the Worker (`bundled: true` in
  `shared/cities.ts`), each a JSON graph and a JSON tree list, routed in memory
  by A\* (`server/lib/routing/`). The Worker is 2.46 MB gzipped, near the 3 MB
  free-plan limit.
- Tel Aviv-Yafo and Jerusalem are built but not bundled: too big for the
  Worker's size limit and its 128 MB of memory.
- Overpass is the bottleneck of the build: Jerusalem took 2.7 hours of retries.

## How big the whole country is

### Measured on the cities we have

Measured 30 November 2026 from the built files (no street heights in these
copies; heights add about 6%).

| City          | Nodes   | Edges   | Street km | Trees   | Graph JSON | Trees JSON |
| ------------- | ------- | ------- | --------- | ------- | ---------- | ---------- |
| Givatayim     | 7,013   | 8,049   | 173       | 9,911   | 0.2 MB     | 0.7 MB     |
| Ramat Gan     | 23,182  | 26,255  | 596       | 27,204  | 0.7 MB     | 1.9 MB     |
| Acre          | 12,480  | 13,727  | 246       | 38,891  | 0.4 MB     | 2.8 MB     |
| Netanya       | 22,716  | 25,691  | 688       | 34,170  | 0.7 MB     | 2.4 MB     |
| Tel Aviv-Yafo | 67,870  | 78,829  | 1,634     | 127,403 | 2.2 MB     | 9.9 MB     |
| Jerusalem     | 158,109 | 170,529 | 2,659     | 361,834 | 5.2 MB     | 27.2 MB    |

The finding that changes the plan: **the graph is small; the trees are not.**
Loaded into the router's typed arrays, Jerusalem's graph takes **20 MB** (8 MB
of typed arrays, 12 MB of heap, most of it the string-keyed cell index) and 25
ms to parse. Tel Aviv-Yafo's takes 9 MB. The 290 MB in
[doc 6](06-shade-routing.markdown#cities-and-the-workers-limits) was almost all
the 362,000 trees parsed as JSON objects. The router needs the trees only to
count those near a route; the shade is already baked into each edge.

### Extrapolated to the country

The graph has about 0.14 nodes per resident in the cities above (0.10 in
Netanya, 0.25 in Acre). For about 10 million people that is **1.4 million
nodes** in towns. Outside towns, the walkable set (`WALKABLE` in
`scripts/pilot/build.ts` includes `track` and `path`) adds farm tracks and
trails, which are sparser in nodes per km but cover most of the land. Allowing
the same again, or a bit more:

| Quantity                               | Estimate              | Basis                                                 |
| -------------------------------------- | --------------------- | ----------------------------------------------------- |
| OSM extract (Geofabrik, Israel + Pal.) | **122 MB** PBF        | Measured: `israel-and-palestine-261129.osm.pbf`       |
| Graph nodes                            | 2.5 to 3.5 million    | 0.14 per resident in towns, the same again outside    |
| Graph edges                            | 3 to 4 million        | 1.1 to 1.15 edges per node in every city above        |
| Street km                              | 60,000 to 90,000      | 17 to 45 nodes per km in the cities, fewer on tracks  |
| Trees                                  | 3.07 million          | Rows in `trees.csv`                                   |
| Graph, packed binary                   | 120 to 160 MB, ~60 gz | 18 B a node, 21 B an edge (see below)                 |
| Trees, packed binary (position + size) | 37 MB                 | 12 B a tree                                           |
| Router memory, whole country           | **250 to 350 MB**     | Packed graph + trees + a reusable search state + Node |

### Measured on the country

`npm run country:build` (PR #25) read the extract of 29 November 2026 on 30
November. The estimates above held:

| Quantity                       | Measured                                                           |
| ------------------------------ | ------------------------------------------------------------------ |
| Walkable ways in the extract   | 513,472 (5.0 million node references)                              |
| Graph nodes                    | **3,031,899** (51,284 more in small islands, dropped)              |
| Graph edges                    | **3,249,643**                                                      |
| Street km                      | **89,190**                                                         |
| `graph.bin`, no shade yet      | 76 MB, 36 MB gzipped                                               |
| Coverage outline               | 29 KB                                                              |
| Build time and memory          | 10 s on a laptop, 1.1 GB at its peak                               |
| Loading `graph.bin` and router | 0.18 s; about 250 MB with the search state                         |
| Routes, 1 to 3 km              | 0.4 to 9.5 ms, in Tel Aviv, Jerusalem, Haifa, Be'er Sheva, Katzrin |

Points in Ramallah, Ariel, Gaza and Amman are outside the area, as they should
be.

**Packed format.** Per node: longitude and latitude as 32-bit integers in
microdegrees (8 B), height as a 16-bit integer in decimetres (2 B), the
adjacency offset (4 B) and a grid-index slot (4 B). Per edge: two arcs of a
target and an edge id (16 B), the length as a 32-bit float (4 B) and the shade
as a byte (1 B). Read straight into typed arrays: no JSON parse, so loading is a
file read.

**Two changes the router needs at this size**, whichever host it runs on:

1. `findPath` (`server/lib/routing/router.ts`) allocates four arrays the size of
   the graph for every search. On 3 million nodes that is 51 MB and a few
   milliseconds of `fill()` per search, and a destination request runs four or
   more searches, a free walk up to eighteen. It has to reuse one search state
   and reset only the nodes it touched. The same holds for the per-edge
   `penalty` arrays.
2. The cell index is a `Map` of string keys to JavaScript arrays. At country
   scale it should be a sorted grid in two typed arrays.

With those, the time of a search depends on how far the walk goes, not on the
size of the graph: A\* only opens the nodes around the route. Expect Jerusalem's
times (5 ms median for a route, 13 ms for a free walk) everywhere.

### Building it

- **Streets**: one Geofabrik PBF instead of Overpass per city: one 122 MB
  download, read in a few seconds per pass by a small PBF reader of our own
  (`scripts/country/pbf.ts`, no dependency). It also has every boundary we need,
  and the addresses and places for search.
- **Coverage area**: Israel proper, the whole Jerusalem municipality (relation
  1381350, East Jerusalem included) and the Golan Heights. OpenStreetMap's
  Israel boundary (relation 1473946) is exactly that: it includes East Jerusalem
  and the Golan Heights and leaves out the West Bank and Gaza. The build uses it
  together with the Jerusalem municipality. Clip the walkable ways to that
  polygon, plus 300 m so routes can use the streets at its edge.
- **Shade**: the same samples every 2 m as today, about 80 million samples for
  the country. Done in tiles of 0.1° (about 10 km): for each tile, read the
  trees in it from the CSV (one pass, bucketed by tile into the cache), read its
  CHMv2 window, score its edges, and drop it. Peak memory stays near one tile's
  data. Israel is about 20 CHMv2 zoom-10 tiles; reading windows only over tiles
  with streets keeps the download to a few GB, cached like today.
- **Heights**: GLO-30 cells cover Israel in about 12 1° cells, a few hundred MB,
  cached once.
- **Output**: `graph.bin`, `trees.bin`, `coverage.json` (the outline), and
  `places.bin` (for search), with a manifest that names the build date and
  sources. Written to an R2 bucket, versioned by date, so the service can load a
  new build and the old one stays for a rollback.
- **Runs** on a laptop or once a month in CI. Expected under an hour once the
  caches are warm.

### Building shadows for the country

The country graph has building shadows per hour, as Givatayim, Ramat Gan, Acre
and Netanya do (see
[Building shadows](06-shade-routing.markdown#building-shadows) in doc 6): the
same six hours (8:00 to 18:00) of 15 July, the same 1 m shadow grids and the
same test (a sample is shaded at an hour if it is under a tree or in a
building's shadow). `npm run country:build -- --no-sun` leaves them out.

How the build does it:

1. **The buildings** (`scripts/country/buildings.ts`). The passes the build
   already makes also collect building multipolygons (relations) and building
   ways, as runs of node ids in one growing array. Their node ids go into the
   sorted `NodeTable` with the streets', so the node pass places them too: 9.8
   million nodes instead of 5 million, and no `Map` of every node. Heights are
   `buildingHeight`'s (`scripts/pilot/buildings.ts`). The placed outlines are a
   `BuildingSet`: coordinates in one `Float64Array`, a height per building, and
   the buildings bucketed by the 0.02° tile of their first corner.
2. **The shadows, tile by tile** (`scoreTileEdges` in
   `scripts/country/shade.ts`). Each 0.02° tile draws the six hours' shadow
   grids over its streets (their box plus 10 m, clipped to the tile and its 50 m
   pad), from the buildings whose first corner is within 300 m (`MAX_SHADOW_M`)
   of that box, with the sun as seen from the tile. Then `shadeByHour` scores
   the tile's edges with the tile's tree test (CHMv2 and יע"ד crowns); the
   trees-only score comes from the same samples. A tile with no buildings near
   gets its trees-only score at every hour, without drawing grids.
3. **The output.** `encodeGraph` writes the bytes as `sun` (one per edge and
   hour, in percent), and `manifest.json` names the day and hours, the shaded
   share at each hour and the buildings by height source.

**Checked against Givatayim.** A build of the box 34.79,32.05,34.83,32.09 (36 s,
1.3 GB at its peak) matches 5,725 of Givatayim's 8,049 edges by their ends. On
those, by length, against `npm run pilot:sun`:

| Hour  | `pilot:sun` | Country build | Mean difference per edge |
| ----- | ----------- | ------------- | ------------------------ |
| Trees | 22.5%       | 22.5%         | 0.1 points               |
| 8:00  | 49.3%       | 49.7%         | 1.0 points               |
| 10:00 | 33.0%       | 33.3%         | 0.8 points               |
| 12:00 | 27.2%       | 27.5%         | 0.6 points               |
| 14:00 | 28.5%       | 28.7%         | 0.7 points               |
| 16:00 | 35.6%       | 36.0%         | 1.0 points               |
| 18:00 | 53.4%       | 53.7%         | 1.0 points               |

The small differences come from the footpaths (the country build knows every
piece's way; `pilot:sun` matches them by position and counts the unmatched as
streets) and from the sun being placed per tile rather than per city.

**The whole country**, built 2 December 2026 from the extract of 1 December:

| Quantity                     | Measured                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Buildings                    | 1,022,304: 6,022 with `height`, 24,717 with levels, 991,565 by default                                                |
| Graph                        | 3,032,551 nodes, 3,250,352 edges, 89,200 street km                                                                    |
| Shaded, by length            | trees 7.5%; with buildings 13.0% at 8:00, 9.2% at 10:00, 8.2% at 12:00, 8.4% at 14:00, 10.0% at 16:00, 14.9% at 18:00 |
| `graph.bin`                  | 107.9 MB, 47.3 MB gzipped (88.4 MB and 36.3 MB of it without the hours)                                               |
| Build time, cold CHMv2 cache | 38.5 min (36 min of it the tiles, mostly downloading 5,240 windows)                                                   |
| Build time, warm caches      | 3.7 min (3.5 min of it the tiles); the same `graph.bin`, byte for byte                                                |
| Build memory                 | 1.9 to 2.0 GB at its peak (1.1 GB with streets only)                                                                  |
| Router service               | loads in 0.21 s; 252 MB after loading, 369 MB after three hours' routes                                               |

The country's shares are low because most of its 89,000 km are tracks and paths
across open country, with neither trees nor buildings; in Givatayim they match
the city build (above).

**Memory in the service.** `Graph.shadeAt` makes a 32-bit array per hour on
first use: 13 MB each, 78 MB if all six are asked for. Measured in the
`linux/amd64` image (under emulation on an arm64 Mac), with trees and places
loaded: 775 MB after two hours' routes and 830 MB at its peak with all six and a
free walk, inside the 1 GiB `basic` container but with under 200 MB to spare. If
the container runs short, read the bytes directly in the search (dividing
by 100) instead of making the 32-bit arrays.

**Deployed 22 December 2026** as `greenpath-router:2026-12-22b`: the graph of 22
December (with stairs and benches, as in `greenpath-router:2026-12-22`) and the
server that takes the Worker's confirmed access phrases (`access`) on step-free
routes. To roll back, pin `greenpath-router:2026-12-22` in `wrangler.jsonc`
again.

Before it, `greenpath-router:2026-12-14`: the build of 14 December, which keeps
every connected network of 200 nodes or more (so east Jerusalem neighbourhoods
such as Kafr Aqab route), with the free walk's loop corners chosen by walking
distance. 703 MB in the emulated image after loading.

Before it, `greenpath-router:2026-12-02`: the build of 2 December with building
shadows, places, towns and trees (`npm run country:trees`). Answers carry
`shade_hour` (the hour the walk's shade was scored for).

## Where it runs

The Worker stays the only front door: the browser and the new phone app call
`/api/routes` as now. For a point outside the bundled cities, or eventually for
every point, the Worker forwards the request to the routing service and returns
its answer. The bundled cities stay as the fallback when the service is down.

```
 browser / phone app
        │  POST /api/routes (unchanged)
        ▼
 Worker (Hono) ─── bundled city? ──► in-memory router (today's path, fallback)
        │
        └── otherwise ──► routing service: whole-country graph from R2
                          POST /route   (same request and response schema)
                          GET  /search  (addresses and places)
```

### The hosts

Prices checked 30 November 2026; check again before buying.

|                         | **Cloudflare Containers**                                                                                                                                   | **Fly.io**                                          | **Hetzner VPS**                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Size that fits          | `basic`: 1 GiB, 1/4 vCPU, 4 GB disk (router + own search). `standard-1`: 4 GiB, 1/2 vCPU, if Photon runs beside it                                          | shared-cpu-1x with 1 to 2 GB                        | CAX11 / CX22 class: 2 vCPU, 4 GB                                                            |
| Monthly cost            | Workers Paid $5, plus about $7 for `basic` running all month (memory $0.0000025 per GiB-second, disk, CPU only while busy); about $27 more for `standard-1` | about $6 (1 GB) to $13 (2 GB), plus a volume        | roughly €5 to €10 after the June 2026 price rise; the cheap lines show limited availability |
| Accounts                | **None new**: the Cloudflare account, Wrangler and R2 we already use                                                                                        | A new account and a card                            | A new account, a card, and running a server                                                 |
| How the Worker calls it | A Durable Object binding (`@cloudflare/containers`), not public, no auth to build                                                                           | Public HTTPS, needs a shared secret                 | Public HTTPS, needs a shared secret, TLS and a firewall                                     |
| Cold start              | Seconds when an instance starts (pulling the image, reading the graph from R2 or the image); avoid with a long `sleepAfter` or by keeping one instance warm | Seconds if machines auto-stop; none if one stays on | None: always on                                                                             |
| Data                    | Graph baked into the image or read from R2 at start. Disk is not kept between starts                                                                        | Volume or image                                     | Local disk                                                                                  |
| Ops                     | Deployed by `wrangler deploy` with the Worker; logs in the same dashboard                                                                                   | `fly deploy`, a second dashboard                    | OS updates, backups and monitoring are ours                                                 |
| Room for Nominatim      | No (needs PostgreSQL on a kept disk)                                                                                                                        | Yes, with a volume                                  | Yes                                                                                         |

**Recommendation: Cloudflare Containers**, `basic` instance. The country router
fits in 1 GiB with room to spare, the project already deploys with Wrangler, R2
is in the same account, and the Worker reaches the container through a binding,
so there is no public endpoint or secret to look after. It needs the Workers
Paid plan ($5 a month), which also lifts the Worker's own 10 ms CPU and 3 MB
size limits. Cold starts are the risk: the routing PR will measure them, and if
they are too slow, keep one instance running (the cost above already assumes
that).

A Hetzner VPS is the cheapest per GB and the only good home for Nominatim, but
it is a server to run. Fly.io sits in between and brings nothing the Cloudflare
option lacks for this.

### The routing engine

|                         | **Our router (today's code)**                                 | **GraphHopper**                                                                                 | **Valhalla**                             | **OSRM**                                       |
| ----------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| Shade cost              | Yes, already                                                  | Yes: a custom encoded value per edge, used by a custom model (done for shade in Nantes)         | Needs a new costing in C++               | Baked into a Lua profile; a rebuild per change |
| Hills avoid / seek      | Yes, already, including the knee penalty and the seek mode    | Partly: average slope per edge, no per-direction climb cost in the same form                    | Has hill costing for walking, not "seek" | Only through the profile                       |
| Free walks (loops)      | Yes, already                                                  | Round trip exists, but not our triangles with "go back a different way" penalties               | No                                       | No                                             |
| Alternatives            | Ours: β = 0, 1, 3, 8 with dedupe                              | Built in, but costed on one model, so we would call it several times                            | Built in                                 | Built in, poor on foot                         |
| Memory for the country  | 250 to 350 MB                                                 | 1 to 2 GB (JVM)                                                                                 | 1 to 2 GB                                | 1 to 2 GB                                      |
| Work to get there       | Packed format, reusable search state, a Node server around it | A Java import step for shade and heights, a new response mapper, two code paths to keep in step | C++ fork                                 | Rigid                                          |
| Same answers as bundled | Yes: the bundled fallback and the service run the same code   | No: routes would differ between the pilot cities and the rest                                   | No                                       | No                                             |

**Recommendation: keep our router.** Walks are short (under about 10 km), so A\*
without contraction is fast enough on any size of graph once the search state is
reused. Shade, the hill modes and free walks are already written and tested, and
running the same code in the Worker and in the container keeps the answers
identical. GraphHopper is the fallback if we later want long routes,
turn-by-turn instructions or contraction speed-ups; it could read the same shade
values.

## Search for the whole country

The main session is adding on-device search over the bundled cities' streets
(`client/features/places/`, `scripts/pilot/places.ts`, one point per street
name). That cannot scale to the country: house numbers and landmarks for 10
million people are far too much to send to every phone. Search moves to the
server, as `GET /api/places?q=&near=` on the Worker, forwarded to the same
service.

|                 | **Our own index** (from the same PBF)                                                  | **Photon**                                              | **Nominatim**                                      |
| --------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------- |
| What it finds   | Streets, house numbers (`addr:*`), named places, in he, ar, en                         | The same, with typo tolerance and ranking               | The same; best at full addresses, weak at prefixes |
| Type-ahead      | Yes, prefix search                                                                     | Yes, made for it                                        | No                                                 |
| Runs            | Inside the routing container, about 100 to 200 MB                                      | Java + OpenSearch, 2 to 4 GB, starts in tens of seconds | PostgreSQL, 2 to 4 GB RAM, 10 to 15 GB kept disk   |
| Fits Containers | Yes                                                                                    | Only on `standard-1` or larger, slow cold start         | No                                                 |
| Work            | Hebrew and Arabic normalising (niqqud, geresh, "רחוב", ה־ prefix), ranking by distance | Configure languages he, ar, en; import                  | Import and run a database                          |

**Recommendation: our own index first**, in the routing container, built from
the same PBF in the same pipeline, with the same row shape as `places.json` so
the screens change little. If its matching is not good enough, move to Photon
(which means a `standard-1` container or a VPS). OSM house numbers are patchy
outside the big cities; the government address list (data.gov.il, "כתובות") is
far more complete, but its licence has to be checked first.

**How search moves to the server**, without touching the main session's files
now:

1. The service gets `/search` and the Worker `GET /api/places`.
2. A client hook with the same result type as `usePlaceSearch` calls it, and the
   destination picker uses on-device search inside the bundled cities and the
   server elsewhere (or everywhere, once it is fast).
3. Typing is then sent to our server, unlike today. The privacy note in the app
   has to say so; nothing is logged with the query.

## The app, country-wide

Today the client and server think in a list of cities (`CITIES`, `citiesNear`,
`isInSupportedArea`, `PILOT_AREA`, the `outside_pilot_area` error). The plan
keeps every current field, so older web clients and the new phone app keep
working:

- **Routes**: request and response schemas in `shared/schemas/route.ts` stay as
  they are. `city` becomes the municipality the start is in (from the municipal
  boundaries in the PBF), so the "routes in …" label still works. `area` keeps
  its meaning. A point outside the coverage still gets `outside_pilot_area`
  (renaming the code would break clients); its message says "Israel and
  Jerusalem" instead of a list of cities.
- **Coverage**: a new `GET /api/coverage` returns the simplified outline (a few
  KB) and the build date. `isInSupportedArea` checks the outline once it has
  loaded, and the city boxes until then.
- **Cities**: `GET /api/cities` stays as the list of featured cities, with
  statistics, for the summary screens. The bundled flag keeps meaning "the
  Worker can route here without the service".
- **Trees on the map**: `GET /api/trees?bbox=` reads from the service's packed
  trees outside the bundled cities, same response.
- **Starting point without location**: stays the first city's centre.
- **Versioning**: no breaking change is planned. If one is ever needed, it goes
  under `/api/v2/` and the phone app moves on its own schedule.

## The pull requests

Each is small, green on its own, and leaves the app working:

1. **This design doc.**
2. **Packed graph and router at scale** (no host needed): the binary graph and
   tree format, a reader into typed arrays, a reusable search state in
   `findPath`, a typed-array cell grid. The Worker's bundled cities move to the
   packed files too, which shrinks the bundle and its memory. Tests compare
   routes before and after.
3. **Country pipeline**: `npm run country:build` reads the Geofabrik PBF, cuts
   the coverage area, scores shade tile by tile, adds heights, writes the packed
   files and a manifest. Uploading to R2 is a separate command, run by hand.
4. **Routing service**: `services/router/`, a small Node HTTP server around
   `server/lib/routing/`, with a Dockerfile; container config in
   `wrangler.jsonc` and a `/route` endpoint with the same schemas. Deploying it
   is a separate, approved step.
5. **The Worker forwards to the service** outside the bundled cities, with a
   timeout and the bundled path as the fallback; `/api/coverage`; the trees API
   reads from the service outside the bundled cities.
6. **The app country-wide**: coverage outline in the client, messages and
   labels, the municipality as `city`.
7. **Server-side search**: the place index in the pipeline, `/search` in the
   service, `GET /api/places` in the Worker. The switch in the destination
   picker follows once the main session's on-device search has landed.

PRs 2 and 3 need no host and no money.

## Decisions

Approved 30 November 2026:

1. **Host**: Cloudflare Containers, one `basic` instance behind the Worker. This
   needs the **Workers Paid plan, $5 a month**, plus about $7 a month for the
   instance. Upgrading the plan and the first deploy are confirmed separately,
   when the routing service PR is ready.
2. **Engine**: our own router, with a packed graph and a reusable search state.
3. **Search**: our own index in the routing service. Photon is the upgrade path.
4. **Coverage**: Israel proper, all of Jerusalem, and the Golan Heights.
5. **R2**: a bucket for the builds, `greenpath-routing`. It is free up to 10 GB;
   a build is under 300 MB. Created when the first build is uploaded.

## Deployed (30 November 2026)

The stack #22 → #25 → #27 → #29 → #30 → #31 → #34 → #36 is deployed to
app.greenpath.workers.dev, with the Workers Paid plan and one `basic` container.
The data is the build of 30 November, from the extract of 29 November. The first
request after the container has slept takes about 7 s; after that, routes take
about 0.3 s.

To ship new data: `npm run country:build`, `npm run country:places` and
`npm run country:trees`, then `npm run router:image -- <build folder>`; build
and push the image as `services/router/Dockerfile` says; change
`containers.image` in `wrangler.jsonc`; deploy.

### The domain greenpath.org.il

1. Add the domain to the Cloudflare account (Free plan), and keep the records it
   imports, such as email.
2. At the .il registrar, replace the nameservers with the two Cloudflare gives.
   The registry checks that they already answer, so do step 1 first.
3. When the zone is Active, add it to `wrangler.jsonc` as a custom domain
   (`"routes": [{ "pattern": "greenpath.org.il", "custom_domain": true }]`) and
   deploy. Cloudflare creates the DNS record and the certificate.
4. Passkeys are tied to the domain: in Supabase, set the Relying Party ID to
   `greenpath.org.il` and its origin to `https://greenpath.org.il`, and the Site
   URL and Redirect URLs to the new address. Passkeys made on workers.dev stop
   working, so people sign in once by email link and make a new one.

## Sources

- Geofabrik Israel and Palestine extract:
  https://download.geofabrik.de/asia/israel-and-palestine.html
- Cloudflare Containers pricing:
  https://developers.cloudflare.com/containers/platform/pricing/
- Cloudflare Containers limits and instance types:
  https://developers.cloudflare.com/containers/platform/limits/
- Fly.io pricing: https://fly.io/docs/about/pricing/
- Hetzner price adjustment (June 2026):
  https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/
- GraphHopper custom models:
  https://docs.graphhopper.com/openapi/custom-profiles
- Photon: https://github.com/komoot/photon
- Nominatim: https://nominatim.org/
