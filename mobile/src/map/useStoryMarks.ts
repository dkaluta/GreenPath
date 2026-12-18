import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { getStoryTrees } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { MapMarker } from "@/map/MapView";

/**
 * A small mark on each tree with notes (tree stories), in the same tiles
 * as the trees to verify. Signed in only. As the web's useStoryMarks.
 */
export function useStoryMarks(
  tiles: readonly [number, number, number, number][],
): MapMarker[] {
  const { session } = useAuth();
  const results = useQueries({
    queries: tiles.map((bbox) => ({
      queryKey: ["stories", "box", ...bbox],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getStoryTrees(bbox, signal),
      enabled: session !== null,
      staleTime: 5 * 60_000,
    })),
  });
  // Worked out again only when a tile's answer changes.
  const stamp = results.map((r) => r.dataUpdatedAt).join(",");
  return useMemo(() => {
    const marks = new Map<string, MapMarker>();
    for (const result of results)
      for (const tree of result.data?.trees ?? [])
        marks.set(tree.tree_id, {
          id: `story:${tree.tree_id}`,
          position: [tree.lng, tree.lat],
          kind: "story",
        });
    return [...marks.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
}
