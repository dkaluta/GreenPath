# Map overlays: the route, the trees to verify, the location dot

What the map draws over the base map, on the website and on the phone, as the
Figma frames "מפה · גרסאות סופיות" have it (file `0o5WXuCJZgpvKmoM8FypEF`, page
"שפה גרפית"): 723:5958 (navigation), 723:6364 (clusters), 723:6285 (single
trees), 723:6206 (selected tree), and the dark 736:297.

## On a walk (navigation)

- What is left of the route is yellow (`--map-route`) with a dark-yellow edge
  (`--map-route-casing`); what has been walked is a light line with dark dots
  (`--map-walked`, `--map-walked-dots`). Line kinds `route` and `walked`.
- The start is a small light dot in a thick dark ring (marker kind `start`); the
  destination is the brown pin with a yellow dot (`gp-pin`).
- Our own location is a dark dot in a light ring with a soft yellow halo, and
  the distance left beside it ("עוד 820 מ׳", `screens.navigate.left`). On the
  phone the map follows this dot itself (the system's tracking would bring the
  system's blue dot back), zooming in to 17 on the first fix.
- The trees to verify within 15 m of the route show their species stamp; the
  next one ahead (the one the walk prompts for, else the first not yet passed)
  is large and yellow. Below zoom 15 only that next tree shows, or the others
  would pile up along the line.

## On the home map

- From zoom 15, the trees to verify in view. Trees close together merge into a
  pill with the most common stamp and a count; a tap on a pill zooms in until
  they stand apart (zoom 17.2). From zoom 17 every tree stands alone.
- A tap on a tree grows its badge into the large yellow disc (260 ms) and then
  opens the verification for it: `/navigate/stop` on the web,
  `/contribute?tree=` on the phone.

## How it is built

- `client/features/map/treesToVerify.ts`: the trees from GET /api/trees that
  have a species, the clustering (our own greedy grid in Web Mercator pixels,
  stable by id), what a tap does, the GeoJSON for the layer, and which grid
  tiles to load (0.005° a side: a 0.015° box in the city centre passes the
  2000-tree limit of /api/trees and comes back cut). Tests next to it.
- `client/features/map/markerIcons.ts`: the stamps (ficus, olive, pine, cypress,
  acacia; `stampFor` picks one by genus or Hebrew name), the badge, the
  next/selected disc, the pills and the pin, as SVG strings.
- `client/features/map/overlayStyle.ts`: the overlay layers and their ids
  (`OVERLAY`); `style.ts` puts them among the base layers.
- Web: `mapImages.ts` draws the SVGs into the map at run time; `verifyLayer.ts`
  keeps the layer, the taps and the growing disc (an HTML marker).
- Phone: `scripts/map-icons.ts` turns the same SVGs into 3× PNGs in
  `mobile/assets/map/` and writes `mobile/src/map/markerImages.ts`. Run it again
  after changing `markerIcons.ts` or a marker colour:

```bash
node scripts/map-icons.ts
```

A test in `mobile/src/map/style.test.ts` fails if a picture either theme asks
for is missing. `SelectedTree.tsx` is the growing disc and the distance label,
drawn as views over the map.

- Colours: `--map-route`, `--map-route-casing`, `--map-walked`,
  `--map-walked-dots`, `--map-badge`, `--map-badge-stamp`, `--map-marker`,
  `--map-marker-ring` in `client/styles/tokens.css` (the dark theme changes the
  badge), mirrored in `mobile/src/map/style.ts`.
