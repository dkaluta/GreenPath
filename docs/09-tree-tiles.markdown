# Street trees on the map

The map draws every street tree in the country, about 2.9 million of them, from
the national יער עירוני דיגיטלי database (ODbL). They come as vector tiles: one
PMTiles file in R2, served by the Worker.

## What the map shows

- **Zoom 13–15:** a faint green wash where trees are dense (the `density`
  layer), so the shady neighbourhoods show before the trees do.
- **From zoom 15:** each tree's crown to scale, in the shaded-street green.
  Trees from a street survey are darker; trees found only from aerial photos (no
  species yet) are lighter.
- **From zoom 17:** a ring at each trunk, like the pins in the Figma home
  screen: dark for a tree "in the database" (surveyed), faint for one "worth
  updating" (from the air).
- **Tap a tree** for its species (Hebrew and Latin), height and crown, and a
  link to its page in the national database. Not on screens that use taps for
  something else, such as placing a pin when reporting a tree.
- **Rare trees** have a yellow sparkle over the crown, and their card says why:
  a heritage tree, or a species rare in the country or in its town (see
  [Rare trees](#rare-trees) below). A check or report of one keeps the mark, and
  the collection shows it with a "rare" badge.
- The phone's map menu has a "Trees" filter that hides all of it; the web has no
  switches. The trees' own shadows are drawn on the phone only: the web sets
  them aside (`treeShadows: false` in `client/features/map/MapView.tsx`).
- **Drinking fountains** (from zoom 15) and **benches** (from 16), on the phone
  only for now (the web sets them aside: `amenities: false`), come from the same
  file, from OpenStreetMap. Tap one for what it is and what OSM says about it: a
  fountain fills bottles, works only in summer, has water for dogs; a bench has
  a backrest, a roof, so many seats, is made of wood. The card links to the node
  on openstreetmap.org, where anyone can fix it. The "Water fountains" and
  "Benches" filters hide them. The base map's own tiles have fountains without
  any of these tags and no benches at all, which is why they are ours.
- Tree, fountain and bench cards on the home screen offer **walk here**, which
  opens the routes to that point. A fountain or bench wins over the crown it
  stands under.

Whether someone has verified a tree in GreenPath is not in the tiles; that lives
in our database and changes daily.

## The tiles

`npm run country:tree-tiles` (`scripts/country/tree-tiles.ts`) reads the
national CSV (1.6 GB; see [06-shade-routing](06-shade-routing.markdown) for
where to get it), keeps one row per tree id (the survey's when a tree is listed
twice) and only trees inside Israel's box, and writes
`scripts/country/.cache/tiles/trees.pmtiles`:

| Layer       | Zooms  | Per point                                                                                                                                                                                 |
| ----------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trees`     | 15     | `id` (מזעץ), `he`, `la`, `canopy` (m²), `height` (m), `source`, `rare` (heritage, species or city; only on rare trees)                                                                    |
| `density`   | 13, 14 | `n`, trees in a cell of a 64 × 64 grid in the tile                                                                                                                                        |
| `amenities` | 15     | `kind` (fountain or bench), `id` (OSM node), `name`, `name:en`, `name:ar`, `bottle`, `seasonal`, `covered`, `wheelchair`, `operator`, `dog`, `backrest` ("yes"/"no"), `seats`, `material` |

The fountains and benches are read from the country's OSM extract (`--osm`, by
default `scripts/country/.cache/israel-and-palestine-latest.osm.pbf`, the one
`npm run country:build` downloads; see
[07-country-routing](07-country-routing.markdown)), by
`scripts/country/amenities.ts`: `amenity=drinking_water` nodes, taps
(`man_made=water_tap`) and fountains (`amenity=fountain`) tagged
`drinking_water=yes`, and `amenity=bench` nodes, without fountains marked
disused, broken or not drinkable. The December 2026 extract has 2,701 fountains
and 4,958 benches; they add 0.3 MB to the file.

### Rare trees

`scripts/country/rarity.ts` marks a tree from the whole country at once, the
first of these that fits (the thresholds are `RARITY_RULES` there):

- **heritage**: `מורשת` in `importance-botanical`; "עתיק" (ancient), "ותיק מאוד"
  (very old) or "לשימור" (for preservation) in its genus or the surveyor's
  notes; or a story in `importance-historic`, which only the Israel Oak
  Society's register of notable oaks has.
- **species**: 15 surveyed trees or fewer in the whole country.
- **city**: 2 or fewer in its town (`muni_name`), in a town with at least 1,000
  surveyed trees of known species, when the rest of the country has at least 50.
  There were giants too (a trunk or height far past its species', or a crown in
  the widest 0.1% seen from the air), 2,836 of them, most from the air; they
  were dropped in December 2026. Tiles built before that still say `giant`: the
  app and the server read it as no mark (`rarityFrom` in `shared/rarity.ts`), so
  it gets no sparkle and no badge.

The December 2026 CSV gives 1,258 rare trees: 815 heritage, 378 species and 65
city. The server reads a checked tree's mark from the tiles
(`server/lib/tiles/rarity.ts`) when it saves the check, so a new build of the
tiles does not change what someone already found.

The map overzooms the zoom 15 tiles, so there is no need for 16 and up. The
December 2026 build: 2,945,496 trees (542,248 surveyed), 5,157 tiles, **40.3
MB**; half the tiles are under 3 KB gzipped and the largest is 70 KB. It takes
about 30 seconds and 2 GB of memory.

The script needs no tippecanoe: `scripts/country/mvt.ts` writes the vector tiles
and `scripts/country/pmtiles-write.ts` the PMTiles file. The format's shared
parts (tile ids, header, directories) are in `server/lib/tiles/pmtiles.ts`.

## Serving

`GET /api/tiles/trees/{z}/{x}/{y}` (`server/routes/tiles.ts`) reads the file
from the R2 bucket bound as `TREE_TILES` (`wrangler.jsonc`), key
`trees.pmtiles`. The Worker keeps the header and directory in memory, so a tile
is one range read; it pins reads to the file's etag and reads the directory
again after a new upload. Empty tiles, and a missing bucket, answer 204, so the
map just has no trees.

Tiles are kept gzipped in the file. The Worker unzips them and the runtime gzips
them again on the way out: passing the stored bytes through as they are breaks
in local development (Miniflare cuts them at the zipped length).

## Uploading a new build

The bucket has to exist before the first deploy with this binding.

```bash
npx wrangler r2 bucket create greenpath-trees
```

```bash
npx wrangler r2 object put greenpath-trees/trees.pmtiles --file scripts/country/.cache/tiles/trees.pmtiles --remote
```

R2 keeps it in the free tier (10 GB stored, 10 million reads a month).

## Local development

`npm run dev` runs the Worker with a local R2. Vite's root is `client/`, so its
local state is in `client/.wrangler`:

```bash
npx wrangler r2 object put greenpath-trees/trees.pmtiles --file scripts/country/.cache/tiles/trees.pmtiles --local --persist-to client/.wrangler/state
```

The phone app asks the API it is pointed at (`EXPO_PUBLIC_API_URL`) for the same
tiles.
