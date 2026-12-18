import type {
  CreateStoryInput,
  Stories,
  Story,
  StoryReportReason,
  StoryTrees,
} from "@shared/schemas/story";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { MapMarker } from "../map";

/*
 * Tree stories (server/routes/stories.ts): the notes of one tree, and
 * adding, marking, reporting and deleting one. Each change refetches the
 * tree's notes, so what is shown is what the server keeps.
 */

export const storyKeys = {
  tree: (treeId: string) => ["stories", treeId] as const,
  box: (bbox: readonly number[]) => ["stories", "box", ...bbox] as const,
};

export function useStories(treeId: string) {
  return useQuery({
    queryKey: storyKeys.tree(treeId),
    queryFn: ({ signal }) =>
      api<Stories>(`/api/stories?tree=${encodeURIComponent(treeId)}`, {
        signal,
      }),
  });
}

function useRefresh(treeId: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: storyKeys.tree(treeId) });
}

export function useAddStory(treeId: string) {
  const refresh = useRefresh(treeId);
  return useMutation({
    mutationFn: (input: Omit<CreateStoryInput, "tree_id">) =>
      api<Story>("/api/stories", {
        method: "POST",
        body: { ...input, tree_id: treeId },
      }),
    onSuccess: refresh,
  });
}

export function useHelpful(treeId: string) {
  const refresh = useRefresh(treeId);
  return useMutation({
    mutationFn: ({ id, marked }: { id: string; marked: boolean }) =>
      api<unknown>(`/api/stories/${id}/helpful`, {
        method: marked ? "POST" : "DELETE",
      }),
    onSuccess: refresh,
  });
}

export function useReportStory(treeId: string) {
  const refresh = useRefresh(treeId);
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: StoryReportReason }) =>
      api<{ hidden: boolean }>(`/api/stories/${id}/report`, {
        method: "POST",
        body: { reason },
      }),
    onSuccess: refresh,
  });
}

export function useDeleteStory(treeId: string) {
  const refresh = useRefresh(treeId);
  return useMutation({
    mutationFn: (id: string) =>
      api<void>(`/api/stories/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
}

/**
 * A small mark on each tree with notes, in the map's tiles (the same
 * tiles as the trees to verify: tilesForView). Signed in only.
 */
export function useStoryMarks(
  tiles: readonly [number, number, number, number][],
): MapMarker[] {
  const { user } = useAuth();
  const results = useQueries({
    queries: tiles.map((bbox) => ({
      queryKey: storyKeys.box(bbox),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api<StoryTrees>(`/api/stories/trees?bbox=${bbox.join(",")}`, {
          signal,
        }),
      enabled: !!user,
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
