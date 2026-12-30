import type { Feature, FeatureCollection, Point } from "geojson";
import type { FilterSpecification } from "maplibre-gl";
import {
  iconNames,
  pillDigits,
  pillText,
  type MarkerColors,
} from "./markerIcons";
import { crownRadiusM, MIN_CROWN_M } from "./crown";
import type { LngLat } from "./overlays";

/*
 * The trees waiting to be verified, on the map (Figma frames 4–6 and 1 in
 * "מפה · גרסאות סופיות"):
 *
 *   far out    trees close together merge into a pill with a count;
 *              tapping a pill zooms in on it
 *   close up   each tree on its own, with the default tree
 *   tapped     the tree grows into a yellow disc, then its card opens
 *   on a walk  the trees sit on the route, the next one large and yellow
 *
 * Plain functions, shared by the web and the phone, and tested on their
 * own. The maps draw the result as one GeoJSON source (OVERLAY.verify).
 */

/** A tree someone could verify. */
export type VerifyTree = {
  /** Its מזעץ (the יע"ד id). */
  id: string;
  position: LngLat;
  /** Photographed already, but nobody could tell its species. */
  needsSpecies?: boolean;
  /** The radius its crown is drawn with, in metres (crown.ts). */
  crownM?: number;
};

/** Trees close enough together, at this zoom, to show as one pill. */
export type TreeCluster = {
  /** Stable while the same trees stay together. */
  id: string;
  /** The middle of its trees. */
  position: LngLat;
  count: number;
  ids: string[];
  /** [west, south, east, north], to zoom in on. */
  bounds: [number, number, number, number];
};

export type VerifyItem =
  | { type: "tree"; tree: VerifyTree }
  | { type: "cluster"; cluster: TreeCluster };

/** From this zoom on, every tree stands on its own (frame 5). */
export const CLUSTER_MAX_ZOOM = 17;
/** Trees closer than this on screen, in pixels, share a pill. */
export const CLUSTER_RADIUS_PX = 36;
/**
 * Further out than this the trees are not shown at all: a wider view
 * would need too many tiles of trees.
 */
export const VERIFY_MIN_ZOOM = 15;

/**
 * On a route, its trees show further out than on the home map, as Ready
 * for dev's routes have them over a whole route (1058:525); further out
 * still they would pile up along the line.
 */
export const VERIFY_ROUTE_MIN_ZOOM = 14;

/**
 * A tree from GET /api/trees, if the app can ask about it: its species is
 * known. With `anySpecies`, every tree: on a walk, each tree along the way
 * is one to verify, as Ready for dev's navigation (1058:685) has them, and
 * one of unknown kind is asked about as "the tree on the map" (MatchPage).
 * Few trees in the data have a species, so without it a walk has almost none.
 */
export function verifyTreeFrom(
  tree: {
    id: string;
    lat: number;
    lng: number;
    species_he: string | null;
    species_en: string | null;
    genus: string | null;
    canopy_m2?: number | null;
  },
  { anySpecies = false }: { anySpecies?: boolean } = {},
): VerifyTree | null {
  if (!anySpecies && !(tree.species_he ?? tree.species_en ?? tree.genus)) {
    return null;
  }
  return {
    id: tree.id,
    position: [tree.lng, tree.lat],
    crownM: crownRadiusM(tree.canopy_m2),
  };
}

/**
 * Pixels on a 512-pixel-tile Web Mercator world at `zoom`, as MapLibre
 * counts them, so the radius means the same on the web and the phone.
 */
function project([lng, lat]: LngLat, zoom: number): [number, number] {
  const size = 512 * 2 ** zoom;
  const sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [
    ((lng + 180) / 360) * size,
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  ];
}

/**
 * The trees as the map shows them at `zoom`: alone, or merged with their
 * neighbours into clusters. Greedy and stable: the trees are taken in id
 * order, and each one not yet taken gathers every untaken tree within the
 * radius of it. `keep` (the tapped tree) always stands alone.
 */
export function clusterTrees(
  trees: readonly VerifyTree[],
  zoom: number,
  {
    radius = CLUSTER_RADIUS_PX,
    maxZoom = CLUSTER_MAX_ZOOM,
    keep,
  }: { radius?: number; maxZoom?: number; keep?: string | null } = {},
): VerifyItem[] {
  const unique = [...new Map(trees.map((tree) => [tree.id, tree])).values()];
  if (zoom >= maxZoom) return unique.map((tree) => ({ type: "tree", tree }));

  const sorted = unique.sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const points = sorted.map((tree) => project(tree.position, zoom));
  // A grid of radius-sized cells: neighbours are in the 3 × 3 around.
  const grid = new Map<string, number[]>();
  const cell = (x: number, y: number) =>
    `${Math.floor(x / radius)},${Math.floor(y / radius)}`;
  points.forEach(([x, y], i) => {
    const key = cell(x, y);
    const list = grid.get(key);
    if (list) list.push(i);
    else grid.set(key, [i]);
  });

  const taken = new Uint8Array(sorted.length);
  const items: VerifyItem[] = [];
  sorted.forEach((tree, i) => {
    if (taken[i]) return;
    taken[i] = 1;
    if (tree.id === keep) {
      items.push({ type: "tree", tree });
      return;
    }
    const [x, y] = points[i];
    const members = [i];
    const cx = Math.floor(x / radius);
    const cy = Math.floor(y / radius);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (taken[j] || sorted[j].id === keep) continue;
          const [px, py] = points[j];
          if ((px - x) ** 2 + (py - y) ** 2 > radius * radius) continue;
          taken[j] = 1;
          members.push(j);
        }
      }
    }
    if (members.length === 1) {
      items.push({ type: "tree", tree });
      return;
    }
    items.push({
      type: "cluster",
      cluster: clusterOf(members.map((j) => sorted[j])),
    });
  });
  return items;
}

function clusterOf(trees: VerifyTree[]): TreeCluster {
  let [west, south] = trees[0].position;
  let [east, north] = trees[0].position;
  let lng = 0;
  let lat = 0;
  for (const { position } of trees) {
    west = Math.min(west, position[0]);
    east = Math.max(east, position[0]);
    south = Math.min(south, position[1]);
    north = Math.max(north, position[1]);
    lng += position[0];
    lat += position[1];
  }
  return {
    id: `cluster:${trees[0].id}`,
    position: [lng / trees.length, lat / trees.length],
    count: trees.length,
    ids: trees.map((tree) => tree.id),
    bounds: [west, south, east, north],
  };
}

/** How far in a tapped pill takes the map: just past where it comes apart. */
export const CLUSTER_ZOOM_TO = CLUSTER_MAX_ZOOM + 0.2;

/**
 * Where to point the map when a pill is tapped: its trees' bounds, so the
 * camera can fit them, never further in than CLUSTER_ZOOM_TO, which is
 * past where every pill comes apart.
 */
export function clusterView(cluster: TreeCluster): {
  bounds: [number, number, number, number];
  maxZoom: number;
} {
  return { bounds: cluster.bounds, maxZoom: CLUSTER_ZOOM_TO };
}

/**
 * What the map shows of the trees to verify at `zoom`. On the home map
 * (`cluster`) nothing until VERIFY_MIN_ZOOM, then pills and trees, with the
 * tree being checked (`next`) on its own at every zoom; on a
 * route every tree on it, but further out than VERIFY_ROUTE_MIN_ZOOM only
 * the next one and the tapped one (`keep`).
 */
export function verifyItemsAt(
  verify: {
    trees: readonly VerifyTree[];
    cluster?: boolean;
    next?: string | null;
  },
  zoom: number,
  keep?: string | null,
): VerifyItem[] {
  if (verify.cluster) {
    const alone = verify.trees.filter((t) => t.id === verify.next);
    const rest = alone.length
      ? verify.trees.filter((t) => t.id !== verify.next)
      : verify.trees;
    return [
      ...(zoom < VERIFY_MIN_ZOOM ? [] : clusterTrees(rest, zoom, { keep })),
      ...alone.map((tree) => ({ type: "tree" as const, tree })),
    ];
  }
  const trees =
    zoom < VERIFY_ROUTE_MIN_ZOOM
      ? verify.trees.filter((t) => t.id === verify.next || t.id === keep)
      : verify.trees;
  return trees.map((tree) => ({ type: "tree", tree }));
}

/** The tree with this id, wherever it is among the items. */
export function findTree(
  items: readonly VerifyItem[],
  id: string,
): VerifyTree | null {
  for (const item of items) {
    if (item.type === "tree" && item.tree.id === id) return item.tree;
  }
  return null;
}

/** What a tap on a marker of OVERLAY.verify does. */
export type VerifyTap =
  | { type: "zoom"; bounds: [number, number, number, number]; maxZoom: number }
  | { type: "select"; tree: VerifyTree };

/**
 * A tap on the marker with this id: a pill zooms in on its trees (frame
 * 4 to 5), a tree is selected (frame 6). Null if it is neither, say
 * because the items changed under the finger.
 */
export function tapVerify(
  items: readonly VerifyItem[],
  id: string,
): VerifyTap | null {
  for (const item of items) {
    if (item.type === "cluster" && item.cluster.id === id) {
      return { type: "zoom", ...clusterView(item.cluster) };
    }
    if (item.type === "tree" && item.tree.id === id) {
      return { type: "select", tree: item.tree };
    }
  }
  return null;
}

/** How long a tapped tree takes to grow into its yellow disc, in ms. */
export const SELECT_GROW_MS = 260;

/** A tree turns large and yellow once the person is this close, in metres. */
export const YELLOW_WITHIN_M = 5;

/**
 * The tree the person has reached: the nearest one within YELLOW_WITHIN_M
 * of them, or null. No tree is yellow before.
 */
export function reachedTree(
  trees: readonly VerifyTree[],
  here: LngLat | null | undefined,
): VerifyTree | null {
  if (!here) return null;
  let nearest: VerifyTree | null = null;
  let least = YELLOW_WITHIN_M;
  const perLng = 111_320 * Math.cos((here[1] * Math.PI) / 180);
  for (const tree of trees) {
    const metres = Math.hypot(
      (tree.position[0] - here[0]) * perLng,
      (tree.position[1] - here[1]) * 111_320,
    );
    if (metres > least) continue;
    least = metres;
    nearest = tree;
  }
  return nearest;
}

/** The dashes around a yellow tree go around once in this long, in ms. */
export const RING_TURN_MS = 12_000;
/**
 * And it glows: a ring of light grows out to twice its width and fades.
 * How long one takes, and how often, in ms.
 */
export const PULSE_MS = 900;
export const PULSE_EVERY_MS = 4000;

/** The kind of marker, which sets its picture and size. */
export type VerifyMarkerKind = "tree" | "route" | "next" | "cluster";

export type VerifyFeatureProps = {
  id: string;
  kind: VerifyMarkerKind;
  icon: string;
  /** The count on a pill. */
  count?: string;
  /** Drawing order: larger on top. */
  order: number;
  /** A tree's crown's radius in metres: its badge is never smaller. */
  crown?: number;
};

/**
 * The filter of the crowns and their shadows (CROWN_LAYERS in style.ts),
 * leaving out the trees the map shows as their own badge: the badge takes
 * the place of the tree's crown, among the other crowns, rather than
 * sitting on it (Figma 1841:3584). Trees in a pill keep their crowns. Null
 * when no tree stands on its own.
 */
export function crownFilter(
  items: readonly VerifyItem[],
): FilterSpecification | null {
  const ids = items.flatMap((item) =>
    item.type === "tree" ? [item.tree.id] : [],
  );
  return ids.length === 0
    ? null
    : ["!", ["in", ["get", "id"], ["literal", ids]]];
}

/**
 * The items as GeoJSON for the map. `onRoute` draws the smaller badges of
 * the trees along a walk (frame 1), `next` the one tree that is large and
 * yellow. `selected` is left out: the map shows it apart, growing.
 */
export function verifyToGeoJSON(
  items: readonly VerifyItem[],
  colors: MarkerColors,
  {
    onRoute = false,
    next = null,
    selected = null,
  }: { onRoute?: boolean; next?: string | null; selected?: string | null } = {},
): FeatureCollection<Point, VerifyFeatureProps> {
  const features: Feature<Point, VerifyFeatureProps>[] = [];
  for (const item of items) {
    if (item.type === "cluster") {
      const { cluster } = item;
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: cluster.position },
        properties: {
          id: cluster.id,
          kind: "cluster",
          icon: iconNames.pill(pillDigits(cluster.count), colors),
          count: pillText(cluster.count),
          order: 1,
        },
      });
      continue;
    }
    const { tree } = item;
    if (tree.id === selected) continue;
    const isNext = tree.id === next;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: tree.position },
      properties: {
        id: tree.id,
        kind: isNext ? "next" : onRoute ? "route" : "tree",
        icon: isNext ? iconNames.next : iconNames.badge(colors),
        order: isNext ? 2 : 0,
        crown: tree.crownM ?? MIN_CROWN_M,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * A tile of trees to ask GET /api/trees for, in degrees a side. The API
 * takes up to 0.02°, but in a city centre a box that big has more than
 * the 2000 trees it returns, and the ones cut can be the surveyed trees
 * with a species, the only ones to verify. About 500 m a side stays under.
 */
export const VERIFY_TILE_DEG = 0.005;
/** More tiles than this in view: too far out to ask for trees. */
export const MAX_VERIFY_TILES = 30;

/**
 * The grid tiles that cover a view, [west, south, east, north] each, so
 * panning a little asks for no new trees. Empty when the view is too big.
 */
export function tilesForView([west, south, east, north]: [
  number,
  number,
  number,
  number,
]): [number, number, number, number][] {
  const step = VERIFY_TILE_DEG;
  const x0 = Math.floor(west / step);
  const x1 = Math.floor(east / step);
  const y0 = Math.floor(south / step);
  const y1 = Math.floor(north / step);
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_VERIFY_TILES) return [];
  const tiles: [number, number, number, number][] = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      tiles.push([
        round(x * step),
        round(y * step),
        round((x + 1) * step),
        round((y + 1) * step),
      ]);
    }
  }
  return tiles;
}

/**
 * The tiles a line passes through, with a margin of `marginM` metres on
 * each side: what to ask for the trees along a walk.
 */
export function tilesAlongLine(
  coords: readonly LngLat[],
  marginM = 20,
): [number, number, number, number][] {
  const step = VERIFY_TILE_DEG;
  const tiles = new Map<string, [number, number, number, number]>();
  for (const [lng, lat] of coords) {
    const dLat = marginM / 111_320;
    const dLng = marginM / (111_320 * Math.cos((lat * Math.PI) / 180));
    for (const x of [lng - dLng, lng + dLng])
      for (const y of [lat - dLat, lat + dLat]) {
        const cx = Math.floor(x / step);
        const cy = Math.floor(y / step);
        const key = `${cx},${cy}`;
        if (!tiles.has(key))
          tiles.set(key, [
            round(cx * step),
            round(cy * step),
            round((cx + 1) * step),
            round((cy + 1) * step),
          ]);
      }
  }
  return [...tiles.values()];
}

/**
 * Roughly the box a map of `width` × `height` CSS pixels shows around
 * `center` at `zoom`, [west, south, east, north]: enough to know which
 * tiles of trees to ask for.
 */
export function viewBounds(
  [lng, lat]: LngLat,
  zoom: number,
  width: number,
  height: number,
): [number, number, number, number] {
  const degPerPx = 360 / (512 * 2 ** zoom);
  const halfLng = (width / 2) * degPerPx;
  const halfLat = (height / 2) * degPerPx * Math.cos((lat * Math.PI) / 180);
  return [lng - halfLng, lat - halfLat, lng + halfLng, lat + halfLat];
}

/**
 * The boxes to ask GET /api/trees/unidentified for, covering these tiles:
 * four tiles a side, the most it takes, so a view needs only a few.
 */
export function boxesOfTiles(
  tiles: readonly [number, number, number, number][],
): [number, number, number, number][] {
  const step = VERIFY_TILE_DEG * 4;
  const boxes = new Map<string, [number, number, number, number]>();
  for (const [west, south, east, north] of tiles) {
    const x = Math.floor((west + east) / 2 / step);
    const y = Math.floor((south + north) / 2 / step);
    boxes.set(`${x},${y}`, [
      round(x * step),
      round(y * step),
      round((x + 1) * step),
      round((y + 1) * step),
    ]);
  }
  return [...boxes.values()];
}

const round = (n: number) => Number(n.toFixed(5));
