import { VectorTile, type VectorTileLayer } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { LatLng, Route } from "@shared/schemas/route";

/*
 * A picture of a shared walk for link previews (Open Graph): the streets,
 * parks and water around it, drawn from the same OpenFreeMap tiles and in
 * the same light colours as the web map, with the chosen route in its
 * shaded and sunny stretches and the others faded underneath.
 *
 * This file only makes the SVG, so it runs in tests; ./png.ts turns it into
 * a PNG in the Worker. No text: labels would need fonts and right-to-left
 * shaping, and the preview's title already names the place.
 */

export const WIDTH = 1200;
export const HEIGHT = 630;

/** The light map colours of client/features/map/colors.ts (FALLBACK_MAP_COLORS). */
export const COLORS = {
  land: "#f3f0e8",
  park: "#80af80",
  water: "#d9e7ff",
  building: "#e7e2d7",
  street: "#ffffff",
  streetCasing: "#e2ddd2",
  shade: "#80af80",
  sun: "#d9a441",
  label: "#584533",
};

/**
 * Buildings make the PNG two to three times larger, past the 300 KB that
 * WhatsApp takes for a preview image, and say little at this scale.
 */
const BUILDINGS = false;

/** OpenFreeMap's tiles stop at zoom 14; past that they are drawn larger. */
export const TILE_ZOOM_MAX = 14;
const TILE_SIZE = 512;

/** Streets as the web style draws them: classes, and width at zoom 12 and 18. */
const ROADS: { classes: string[]; widths: [number, number] }[] = [
  { classes: ["path", "pedestrian"], widths: [0.5, 4] },
  { classes: ["minor", "service", "track"], widths: [0.5, 12] },
  { classes: ["secondary", "tertiary"], widths: [1.5, 18] },
  { classes: ["primary", "trunk"], widths: [2, 22] },
  { classes: ["motorway"], widths: [2.5, 24] },
];

export type View = { zoom: number; center: { x: number; y: number } };
export type TileId = { z: number; x: number; y: number };
export type Tile = TileId & { layers: Record<string, VectorTileLayer> };

/** A point in world pixels at a zoom (512-pixel tiles, as MapLibre's). */
function world({ lat, lng }: LatLng, zoom: number) {
  const size = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** The view that fits the points, with room around them, at street level. */
export function viewFor(points: LatLng[]): View {
  const margin = { x: 140, y: 70 };
  let zoom = 17;
  for (; zoom > 10; zoom -= 0.25) {
    const xs = points.map((p) => world(p, zoom));
    const width =
      Math.max(...xs.map((p) => p.x)) - Math.min(...xs.map((p) => p.x));
    const height =
      Math.max(...xs.map((p) => p.y)) - Math.min(...xs.map((p) => p.y));
    if (width <= WIDTH - 2 * margin.x && height <= HEIGHT - 2 * margin.y) break;
  }
  const xs = points.map((p) => world(p, zoom));
  return {
    zoom,
    center: {
      x:
        (Math.min(...xs.map((p) => p.x)) + Math.max(...xs.map((p) => p.x))) / 2,
      y:
        (Math.min(...xs.map((p) => p.y)) + Math.max(...xs.map((p) => p.y))) / 2,
    },
  };
}

/** The tiles the view needs. */
export function tilesFor(view: View): TileId[] {
  const z = Math.min(TILE_ZOOM_MAX, Math.floor(view.zoom));
  const scale = TILE_SIZE * 2 ** (view.zoom - z);
  const tile = (px: number) => Math.floor(px / scale);
  const ids: TileId[] = [];
  const max = 2 ** z - 1;
  for (
    let x = tile(view.center.x - WIDTH / 2);
    x <= tile(view.center.x + WIDTH / 2);
    x++
  )
    for (
      let y = tile(view.center.y - HEIGHT / 2);
      y <= tile(view.center.y + HEIGHT / 2);
      y++
    )
      if (x >= 0 && y >= 0 && x <= max && y <= max) ids.push({ z, x, y });
  return ids;
}

/** Reads a tile's bytes (a .pbf from OpenFreeMap). */
export function decodeTile(id: TileId, bytes: ArrayBuffer): Tile {
  return { ...id, layers: new VectorTile(new PbfReader(bytes)).layers };
}

/** The web style's width for a street at a zoom: exponential, base 1.5. */
function widthAt(zoom: number, [w12, w18]: [number, number]) {
  const t = Math.min(1, Math.max(0, (zoom - 12) / 6));
  const f = (1.5 ** (t * 6) - 1) / (1.5 ** 6 - 1);
  return w12 + (w18 - w12) * f;
}

const n = (v: number) => Math.round(v * 10) / 10;

export type RouteMapInput = {
  routes: Route[];
  /** The route the sharer chose; the shadiest when missing. */
  selectedId?: string;
  from: LatLng;
  /** The destination; none for a free walk. */
  to?: LatLng | null;
  tiles: Tile[];
};

/** The view for the input's routes and ends. */
export function routeView({ routes, from, to }: Omit<RouteMapInput, "tiles">) {
  const points: LatLng[] = [from, ...(to ? [to] : [])];
  for (const route of routes)
    for (const [lng, lat] of route.geometry.coordinates)
      points.push({ lat, lng });
  return viewFor(points);
}

export function drawRouteMap(input: RouteMapInput): string {
  const view = routeView(input);
  const { zoom } = view;
  const left = view.center.x - WIDTH / 2;
  const top = view.center.y - HEIGHT / 2;
  const at = (p: LatLng) => {
    const w = world(p, zoom);
    return [w.x - left, w.y - top] as const;
  };

  // Paths by look, so the SVG has a few long paths, not thousands.
  const fills = {
    landcover: "",
    landuse: "",
    park: "",
    water: "",
    building: "",
  };
  const roads = ROADS.map(() => "");

  for (const tile of input.tiles) {
    const scale = 2 ** (zoom - tile.z);
    const ring = (
      points: { x: number; y: number }[],
      extent: number,
      close: boolean,
    ) =>
      points
        .map((p, i) => {
          const x = (tile.x + p.x / extent) * TILE_SIZE * scale - left;
          const y = (tile.y + p.y / extent) * TILE_SIZE * scale - top;
          return `${i ? "L" : "M"}${n(x)} ${n(y)}`;
        })
        .join("") + (close ? "Z" : "");
    const each = (
      name: string,
      keep: (props: Record<string, unknown>, type: number) => boolean,
      add: (path: string, props: Record<string, unknown>) => void,
    ) => {
      const layer = tile.layers[name];
      if (!layer) return;
      for (let i = 0; i < layer.length; i++) {
        const feature = layer.feature(i);
        if (!keep(feature.properties, feature.type)) continue;
        const polygon = feature.type === 3;
        add(
          feature
            .loadGeometry()
            .map((r) => ring(r, layer.extent, polygon))
            .join(""),
          feature.properties,
        );
      }
    };
    const isPolygon = (_: unknown, type: number) => type === 3;
    each(
      "landcover",
      (p, t) => t === 3 && ["grass", "wood"].includes(String(p.class)),
      (d) => (fills.landcover += d),
    );
    each(
      "landuse",
      (p, t) =>
        t === 3 &&
        ["cemetery", "pitch", "playground", "garden"].includes(String(p.class)),
      (d) => (fills.landuse += d),
    );
    each("park", isPolygon, (d) => (fills.park += d));
    each("water", isPolygon, (d) => (fills.water += d));
    if (BUILDINGS && zoom >= 14)
      each("building", isPolygon, (d) => (fills.building += d));
    each(
      "transportation",
      (p, t) =>
        t === 2 && ROADS.some((r) => r.classes.includes(String(p.class))),
      (d, p) => {
        const i = ROADS.findIndex((r) => r.classes.includes(String(p.class)));
        roads[i] += d;
      },
    );
  }

  const path = (d: string, attrs: string) =>
    d ? `<path d="${d}" ${attrs}/>` : "";
  const line = (d: string, color: string, width: number, extra = "") =>
    path(
      d,
      `fill="none" stroke="${color}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"${extra}`,
    );
  const routePath = (coordinates: [number, number][] | number[][]) =>
    coordinates
      .map(([lng, lat], i) => {
        const [x, y] = at({ lat, lng });
        return `${i ? "L" : "M"}${n(x)} ${n(y)}`;
      })
      .join("");

  const selected =
    input.routes.find((r) => r.id === input.selectedId) ?? input.routes[0];
  const routeWidth = Math.max(7, widthAt(zoom, [3, 12]) * 0.9);
  let routesSvg = "";
  for (const route of input.routes) {
    if (route === selected) continue;
    routesSvg += line(
      routePath(route.geometry.coordinates),
      COLORS.label,
      routeWidth * 0.7,
      ' stroke-opacity="0.35"',
    );
  }
  if (selected) {
    const coords = selected.geometry.coordinates;
    routesSvg += line(routePath(coords), "#ffffff", routeWidth + 6);
    // Shaded and sunny stretches, as client/features/routes/lines.ts splits them.
    let start = 0;
    const shade = selected.segment_shade;
    for (let i = 1; i <= shade.length; i++) {
      const shaded = (shade[start] ?? 0) >= 0.5;
      if (i < shade.length && shade[i] >= 0.5 === shaded) continue;
      routesSvg += line(
        routePath(coords.slice(start, i + 1)),
        shaded ? COLORS.shade : COLORS.sun,
        routeWidth,
      );
      start = i;
    }
  }

  const dot = (p: LatLng, fill: string, r: number) => {
    const [x, y] = at(p);
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${r + 4}" fill="#ffffff"/><circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${fill}"/>`;
  };
  const ends =
    dot(input.from, COLORS.label, 9) +
    (input.to ? dot(input.to, COLORS.shade, 13) : "");

  const casings = ROADS.slice(1)
    .map((road, i) =>
      line(roads[i + 1], COLORS.streetCasing, widthAt(zoom, road.widths) + 3),
    )
    .join("");
  const streets = ROADS.map((road, i) =>
    line(
      roads[i],
      COLORS.street,
      widthAt(zoom, road.widths),
      i === 0 ? ' stroke-dasharray="6 3" stroke-opacity="0.9"' : "",
    ),
  ).join("");

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.land}"/>` +
    path(fills.landcover, `fill="${COLORS.park}" fill-opacity="0.45"`) +
    path(fills.landuse, `fill="${COLORS.park}" fill-opacity="0.3"`) +
    path(
      fills.park,
      `fill="${COLORS.park}" fill-opacity="0.6" fill-rule="evenodd"`,
    ) +
    path(fills.water, `fill="${COLORS.water}" fill-rule="evenodd"`) +
    path(fills.building, `fill="${COLORS.building}"`) +
    casings +
    streets +
    routesSvg +
    ends +
    `</svg>`
  );
}
