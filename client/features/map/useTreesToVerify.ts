import type {
  Tree,
  TreesResponse,
  UnidentifiedResponse,
} from "@shared/schemas/tree";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "../../lib/api";
import { routeKeys } from "../routes/hooks";
import type { StopTree } from "../verifications/flow";
import { boxesOfTiles, verifyTreeFrom, type VerifyTree } from "./treesToVerify";

/**
 * The trees waiting to be verified in these tiles of the GET /api/trees
 * grid (tilesForView, tilesAlongLine), and each one's full record by id
 * for its card. Tiles load on their own and stay cached for an hour. A tree
 * somebody photographed and nobody could name is always one of them, marked
 * `needsSpecies`, so people are sent to it.
 */
export function useTreesToVerify(
  tiles: readonly [number, number, number, number][],
  options: { anySpecies?: boolean } = {},
): { trees: VerifyTree[]; byId: Map<string, Tree> } {
  const { anySpecies = false } = options;
  const results = useQueries({
    queries: tiles.map((bbox) => {
      const key = bbox.map((n) => n.toFixed(5)).join(",");
      return {
        queryKey: routeKeys.trees(key),
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          api<TreesResponse>(`/api/trees?bbox=${key}`, { signal }),
        staleTime: 60 * 60 * 1000,
        retry: 1,
      };
    }),
  });
  const open = useQueries({
    queries: boxesOfTiles(tiles).map((bbox) => ({
      queryKey: ["unidentified", bbox.join(",")],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api<UnidentifiedResponse>(`/api/trees/unidentified?bbox=${bbox}`, {
          signal,
        }),
      staleTime: 5 * 60 * 1000,
      retry: 1,
    })),
  });
  const loaded = [...results, ...open].map((r) => r.dataUpdatedAt).join(",");
  return useMemo(() => {
    const byId = new Map<string, Tree>();
    const trees: VerifyTree[] = [];
    const unnamed = new Set(open.flatMap((r) => r.data?.ids ?? []));
    for (const result of results) {
      for (const tree of result.data?.trees ?? []) {
        if (byId.has(tree.id)) continue;
        const needsSpecies = unnamed.has(tree.id);
        const verify = verifyTreeFrom(tree, {
          anySpecies: anySpecies || needsSpecies,
        });
        if (!verify) continue;
        byId.set(tree.id, tree);
        trees.push(needsSpecies ? { ...verify, needsSpecies } : verify);
      }
    }
    return { trees, byId };
    // Recomputed when a tile arrives, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, anySpecies]);
}

/** A tree's record as the verification card (/navigate/stop) wants it. */
export function stopTreeFrom(
  tree: Tree,
  distance: { side: StopTree["side"]; metres: number },
  needsSpecies = false,
): StopTree {
  return {
    id: tree.id,
    species: tree.species_en ?? tree.genus ?? tree.species_he ?? "",
    street: null,
    houseNumber: null,
    lat: tree.lat,
    lng: tree.lng,
    side: distance.side,
    distanceM: Math.round(distance.metres),
    needsSpecies,
  };
}
