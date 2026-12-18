import type { Stories, Story, StoryReportReason } from "@shared/schemas/story";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

/*
 * Tree stories (server/routes/stories.ts): the notes of one tree, and
 * adding, reporting and deleting one. Each change refetches the tree's
 * notes, so what is shown is what the server keeps.
 */

export const storyKeys = {
  tree: (treeId: string) => ["stories", treeId] as const,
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

export function useAddStory(treeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      api<Story>("/api/stories", {
        method: "POST",
        body: { tree_id: treeId, body },
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: storyKeys.tree(treeId) }),
  });
}

export function useReportStory(treeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: StoryReportReason }) =>
      api<{ hidden: boolean }>(`/api/stories/${id}/report`, {
        method: "POST",
        body: { reason },
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: storyKeys.tree(treeId) }),
  });
}

export function useDeleteStory(treeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<void>(`/api/stories/${id}`, { method: "DELETE" }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: storyKeys.tree(treeId) }),
  });
}
