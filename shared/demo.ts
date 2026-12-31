import type {
  Contribution,
  CreateContributionInput,
} from "./schemas/contribution";
import type { Tree } from "./schemas/tree";
import type {
  CreateVerificationInput,
  Verification,
} from "./schemas/verification";
import { treeCode } from "./treeCode";

/*
 * Demo mode: made-up trees for showing the app live, at Bezalel's campus
 * in the Russian Compound, Jerusalem (since March 2023), outside the Visual
 * Communication Design department, across the street from the Magistrates'
 * Court. One is "the elusive plastic chair tree": photograph a plastic chair
 * and the app identifies it. The other is a Christmas tree.
 *
 * The trees exist only in the browser or on the phone, and only while demo
 * mode is on (client/features/demo/mode.ts). They are never in the database,
 * the tree tiles or the routing data, and nothing said about them is ever
 * saved: reporting or checking one ends with demoContribution() or
 * demoVerification(), made up locally. Only the photo goes to the server, for
 * Claude to say which of them it shows (POST /api/identify), and is deleted.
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
  /** Its badge on the map (client/features/map/markerIcons.ts). */
  icon: "chair" | "christmas";
};

export const PLASTIC_CHAIR_TREE: DemoTree = {
  code: treeCode(LAT, LNG),
  lat: LAT,
  lng: LNG,
  he: "עץ כיסא פלסטיק",
  la: "Sella monoblocca",
  heightM: 4,
  canopyM2: 30,
  icon: "chair",
};

// In the forecourt that opens on Heshin Street further up, between the
// building's two wings (the same way 29881869): far enough from the chair
// that a phone's location does not take one for the other.
const FORECOURT = { lat: 31.78155, lng: 35.2233 };

export const CHRISTMAS_TREE: DemoTree = {
  code: treeCode(FORECOURT.lat, FORECOURT.lng),
  ...FORECOURT,
  he: "עץ חג המולד",
  la: "Abies natalis",
  heightM: 6,
  canopyM2: 12,
  icon: "christmas",
};

export const DEMO_TREES: readonly DemoTree[] = [
  PLASTIC_CHAIR_TREE,
  CHRISTMAS_TREE,
];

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
 * (scripts/country/tree-tiles.ts) plus `demo` and the badge's `icon`, so a tap on one reads like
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
        icon: tree.icon,
      },
    })),
  };
}

/** The demo tree of a species, as recognition names it. */
export function demoTreeOfSpecies(la: string | null | undefined) {
  const name = la?.trim().toLowerCase();
  return DEMO_TREES.find((tree) => tree.la.toLowerCase() === name) ?? null;
}

/**
 * What a chosen demo tree is. Recognition chooses it by the photo
 * (server/lib/treeRecognition.ts); without an answer from it, the tree
 * tapped on the map stands, so the demo works offline too.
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

/** A check of a demo tree, answered on the device in the same way. */
export function demoVerification(input: CreateVerificationInput): Verification {
  const tree = demoTree(input.tree_id);
  if (!tree) throw new Error("Not a demo tree");
  return {
    id: `demo-${tree.code}`,
    tree_id: tree.code,
    lat: tree.lat,
    lng: tree.lng,
    species: input.species ?? null,
    street: null,
    answer: input.answer,
    rarity: null,
    tree_photo_path: null,
    leaves_photo_path: null,
    created_at: new Date().toISOString(),
    award: null,
  };
}
