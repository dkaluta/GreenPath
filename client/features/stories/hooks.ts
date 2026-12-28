import type { CreateStoryInput, Stories, Story } from "@shared/schemas/story";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

/*
 * Tree stories (server/routes/stories.ts): the notes of one tree, adding
 * one and marking one helpful. Each change refetches the tree's notes, so
 * what is shown is what the server keeps.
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
