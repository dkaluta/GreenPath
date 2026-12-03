import type {
  Contribution,
  CreateContributionInput,
} from "./schemas/contribution";
import type { Tree } from "./schemas/tree";
import { treeCode } from "./treeCode";

/*
 * Demo mode: a made-up tree for showing the app live, at Bezalel's campus
 * in the Russian Compound, Jerusalem (since March 2023), outside the Visual
 * Communication Design department, across the street from the Magistrates'
 * Court. It is "the elusive plastic chair tree": photograph a plastic chair
 * and the app identifies it.
 *
 * The tree exists only in the browser or on the phone, and only while demo
 * mode is on (client/features/demo/mode.ts). It is never in the database,
 * the tree tiles or the routing data, and nothing about it is ever sent to
 * the server: reporting it ends with demoContribution(), made up locally.
 */

// On the pavement of Heshin Street (חשין) by Bezalel's west front, facing
// the court (OpenStreetMap way 29881869 and relation 6955943).
const LAT = 31.78112;
const LNG = 35.22331;

export type DemoTree = {
  /** Its מזעץ, from where it stands (shared/treeCode.ts). */
  code: string;
  lat: number;
  lng: number;
  he: string;
  /** Latin, for the other languages, as the national database does. */
  la: string;
  heightM: number;
  canopyM2: number;
};

export const PLASTIC_CHAIR_TREE: DemoTree = {
  code: treeCode(LAT, LNG),
  lat: LAT,
  lng: LNG,
  he: "עץ כיסא פלסטיק",
  la: "Sella monoblocca",
  heightM: 4,
  canopyM2: 30,
};

export const DEMO_TREES: readonly DemoTree[] = [PLASTIC_CHAIR_TREE];

/** A GeoJSON FeatureCollection of points, spelled out for the server's types. */
export type DemoTreeFeatures = {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    geometry: { type: "Point"; coordinates: [number, number] };
    properties: Record<string, string | number | boolean>;
  }[];
};

const DEMO_CODES = new Set(DEMO_TREES.map((tree) => tree.code));

/** Whether a tree id is one of the demo trees. */
export function isDemoTree(id: string | null | undefined): boolean {
  return typeof id === "string" && DEMO_CODES.has(id);
}

export function demoTree(id: string | null | undefined): DemoTree | null {
  return DEMO_TREES.find((tree) => tree.code === id) ?? null;
}

/** The demo trees as GET /api/trees would return them. */
export function demoTreeRecords(): Tree[] {
  return DEMO_TREES.map((tree) => ({
    id: tree.code,
    lat: tree.lat,
    lng: tree.lng,
    species_he: tree.he,
    species_en: tree.la,
    genus: null,
    height_m: tree.heightM,
    canopy_m2: tree.canopyM2,
    source: "survey",
  }));
}

/**
 * The demo trees as map features, with the properties the tree tiles carry
 * (scripts/country/tree-tiles.ts) plus `demo`, so a tap on one reads like
 * a tap on a real tree.
 */
export function demoTreesGeoJSON(): DemoTreeFeatures {
  return {
    type: "FeatureCollection",
    features: DEMO_TREES.map((tree) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [tree.lng, tree.lat] },
      properties: {
        id: tree.code,
        he: tree.he,
        la: tree.la,
        height: tree.heightM,
        canopy: tree.canopyM2,
        source: "survey",
        demo: true,
      },
    })),
  };
}

/**
 * What the photo shows, for a demo tree: always the tree itself. Decided
 * here rather than by the recognition model (server/lib/treeRecognition.ts),
 * so the demo works the same every time, offline included.
 */
export function demoIdentification(
  id: string | null | undefined,
): { he: string; la: string } | null {
  const tree = demoTree(id);
  return tree ? { he: tree.he, la: tree.la } : null;
}

/**
 * A report of a demo tree, answered on the device as the server would
 * answer it, without sending anything.
 */
export function demoContribution(input: CreateContributionInput): Contribution {
  const tree = demoTree(input.tree_id);
  if (!tree) throw new Error("Not a demo tree");
  return {
    id: `demo-${tree.code}`,
    kind: input.kind,
    tree_id: tree.code,
    tree_code: tree.code,
    lat: tree.lat,
    lng: tree.lng,
    species: tree.he,
    condition: input.condition ?? null,
    comment: input.comment?.trim() || null,
    status: "pending",
    ai_status: "done",
    duplicate_of: null,
    created_at: new Date().toISOString(),
  };
}
