import { FIXTURE_TREE } from "./fixture";

/*
 * The tree being checked, carried from the stop screen through the camera
 * to the match screen.
 *
 * In sessionStorage rather than in memory, because phones often reload a
 * tab after the camera has been open, and the person should not have to
 * start again.
 *
 * The phone app takes its types and phoneFields() from here, so nothing in
 * this file imports the web's API or settings.
 */

/** A photo POST /api/uploads took. */
export type UploadedPhoto = {
  path: string;
  url: string | null;
  /** Where the phone was when it was taken, if it shared that. */
  geotag?: { lat: number; lng: number; accuracy_m: number } | null;
};

/** A tree the app asks someone to check. */
export type StopTree = {
  /** The יע"ד id. */
  id: string;
  /** What the dataset says it is, as a scientific name; "" if it does not. */
  species: string;
  street: string | null;
  houseNumber: string | null;
  lat: number;
  lng: number;
  /** Which side of the walker it is on, and how far. */
  side: "left" | "right" | "ahead";
  distanceM: number;
  /** A tree somebody photographed already, whose species nobody could tell. */
  needsSpecies?: boolean;
  /**
   * The species to ask about, one after the other, once the photo was
   * looked at (identify.ts).
   */
  candidates?: TreeCandidate[];
  /** A picture of the species, when there is one. */
  referenceImageUrl?: string | null;
  /**
   * Example pictures of the species from several sides, for the
   * comparison. The whole tree falls back to referenceImageUrl.
   */
  referenceImages?: Partial<Record<ReferenceView, string>>;
};

/** A species a photographed tree could be. */
export type TreeCandidate = {
  species: string;
  /** Recognition's Hebrew name for it. */
  nameHe: string | null;
  /** How sure recognition is, 0 to 1; null for the dataset's own species. */
  confidence: number | null;
};

export type ReferenceView = "whole" | "leaf" | "trunk" | "fruit";
export const REFERENCE_VIEWS: ReferenceView[] = [
  "whole",
  "trunk",
  "leaf",
  "fruit",
];

export type VerifyFlow = {
  tree: StopTree;
  treePhoto: UploadedPhoto | null;
  leavesPhoto: UploadedPhoto | null;
  /** Where the phone was at the photo: points are given only by the tree. */
  phone?: { lat: number; lng: number; accuracy: number } | null;
};

/** The phone's place as POST /api/verifications takes it. */
export function phoneFields(phone: VerifyFlow["phone"]) {
  return phone
    ? {
        phone_location: { lat: phone.lat, lng: phone.lng },
        phone_accuracy_m: phone.accuracy,
      }
    : {};
}

const KEY = "greenpath.verify";

export function readFlow(): VerifyFlow | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as VerifyFlow) : null;
  } catch {
    return null;
  }
}

export function writeFlow(flow: VerifyFlow) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(flow));
  } catch {
    // Not fatal: only a reload mid-flow loses the tree.
  }
}

export function clearFlow() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Starts checking a tree. */
export function startFlow(tree: StopTree): VerifyFlow {
  const flow = { tree, treePhoto: null, leavesPhoto: null };
  writeFlow(flow);
  return flow;
}

/** The flow in progress, or one for the fixture tree. */
export function currentFlow(): VerifyFlow {
  return (
    readFlow() ?? { tree: FIXTURE_TREE, treePhoto: null, leavesPhoto: null }
  );
}
