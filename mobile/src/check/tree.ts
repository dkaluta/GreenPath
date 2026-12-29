import type { StopTree } from "@client/features/verifications/flow";
import type { Tree } from "@shared/schemas/tree";
import { treeCodeCentre } from "@shared/treeCode";

/*
 * The tree a check asks about, from the id the map, the walk's prompt or the
 * Live Activity opened it with (greenpath://check?tree=…).
 */

/** Degrees around the tree's own place: about 20 m, for GET /api/trees. */
const AROUND_DEG = 0.0002;

/** The box to ask GET /api/trees for, or null if the id is not a place. */
export function boxOf(id: string): [number, number, number, number] | null {
  const at = treeCodeCentre(id);
  return (
    at && [
      at.lng - AROUND_DEG,
      at.lat - AROUND_DEG,
      at.lng + AROUND_DEG,
      at.lat + AROUND_DEG,
    ]
  );
}

/**
 * The tree as the check carries it. The id says where it stands, so a check
 * can start before the data answers, or without it: the species is then not
 * known, and the photo alone says what to ask about.
 */
export function stopTree(
  id: string,
  records: readonly Tree[],
): StopTree | null {
  const record = records.find((tree) => tree.id === id);
  const at = record ?? treeCodeCentre(id);
  if (!at) return null;
  return {
    id,
    // As the web's stopTreeFrom (client/features/map/useTreesToVerify.ts).
    species: record?.species_en ?? record?.genus ?? record?.species_he ?? "",
    street: null,
    houseNumber: null,
    lat: at.lat,
    lng: at.lng,
    side: "ahead",
    distanceM: 0,
  };
}
