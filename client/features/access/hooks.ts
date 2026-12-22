import type { CreateAccessInput, TreeAccessList } from "@shared/schemas/access";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

/*
 * Access phrases at one tree (server/routes/access.ts): reading them,
 * saying one standing there (which confirms someone else's, or keeps one's
 * own fresh), and taking one's own back. Each change refetches the list.
 */

export const accessKeys = {
  tree: (treeId: string) => ["access", treeId] as const,
};

export function useTreeAccess(treeId: string) {
  return useQuery({
    queryKey: accessKeys.tree(treeId),
    queryFn: ({ signal }) =>
      api<TreeAccessList>(`/api/access?tree=${encodeURIComponent(treeId)}`, {
        signal,
      }),
  });
}

export function useSayAccess(treeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<CreateAccessInput, "tree_id">) =>
      api<TreeAccessList>("/api/access", {
        method: "POST",
        body: { ...input, tree_id: treeId },
      }),
    onSuccess: (list) => client.setQueryData(accessKeys.tree(treeId), list),
  });
}

export function useDeleteAccess(treeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<void>(`/api/access?tree=${encodeURIComponent(treeId)}`, {
        method: "DELETE",
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: accessKeys.tree(treeId) }),
  });
}
