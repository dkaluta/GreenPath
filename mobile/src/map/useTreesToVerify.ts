import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  verifyTreeFrom,
  type VerifyTree,
} from "@client/features/map/treesToVerify";
import { getTrees } from "@/lib/api";

/**
 * The trees waiting to be verified in these tiles of the GET /api/trees
 * grid (tilesForView, tilesAlongLine), as the web's
 * client/features/map/useTreesToVerify.ts. Tiles load on their own and stay
 * cached for an hour.
 */
export function useTreesToVerify(
  tiles: readonly [number, number, number, number][],
): VerifyTree[] {
  const results = useQueries({
    queries: tiles.map((bbox) => ({
      queryKey: ["trees", bbox.map((n) => n.toFixed(5)).join(",")],
      queryFn: ({ signal }: { signal: AbortSignal }) => getTrees(bbox, signal),
      staleTime: 60 * 60 * 1000,
      retry: 1,
    })),
  });
  const loaded = results.map((r) => r.dataUpdatedAt).join(",");
  return useMemo(() => {
    const seen = new Set<string>();
    const trees: VerifyTree[] = [];
    for (const result of results) {
      for (const tree of result.data?.trees ?? []) {
        if (seen.has(tree.id)) continue;
        seen.add(tree.id);
        const verify = verifyTreeFrom(tree);
        if (verify) trees.push(verify);
      }
    }
    return trees;
    // Recomputed when a tile arrives, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
}
