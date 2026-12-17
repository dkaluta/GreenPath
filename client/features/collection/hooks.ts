import type { Collection } from "@shared/schemas/verification";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

export const collectionKeys = { all: ["collection"] as const };

/** The species the logged-in person has collected, and the streets helped. */
export function useCollection({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: collectionKeys.all,
    queryFn: () => api<Collection>("/api/collection"),
    enabled,
  });
}

/**
 * Deletes one of the person's own sent photos, and the check or report it
 * was sent with (DELETE /api/collection/photos). The garden and the
 * leaderboard are counted from those, so both load again.
 */
export function useDeletePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (path: string) =>
      api("/api/collection/photos", { method: "DELETE", body: { path } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: collectionKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });
}
