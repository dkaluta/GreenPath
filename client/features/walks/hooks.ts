import type { StreetMapped } from "@shared/schemas/street";
import type { CreateWalkInput, Walk } from "@shared/schemas/walk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

export const walkKeys = { all: ["walks"] as const };

/** The logged-in person's latest walks, newest first. */
export function useWalks(enabled = true) {
  return useQuery({
    queryKey: walkKeys.all,
    queryFn: () => api<Walk[]>("/api/walks"),
    enabled,
  });
}

/** Records a finished walk. */
export function useFinishWalk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWalkInput) =>
      api<Walk>("/api/walks", { method: "POST", body: input }),
    onSuccess: (walk) => {
      // Put it at the top of the list straight away, then refetch.
      queryClient.setQueryData<Walk[]>(walkKeys.all, (walks) => [
        walk,
        ...(walks ?? []).filter((w) => w.id !== walk.id),
      ]);
      void queryClient.invalidateQueries({ queryKey: walkKeys.all });
      // Finishing a walk earns points.
      void queryClient.invalidateQueries({ queryKey: ["collection"] });
    },
  });
}

/** How much of a street is checked, at a path from streetPath (street.ts). */
export function useStreetMapped(path: string | null) {
  return useQuery({
    queryKey: ["street", path],
    queryFn: ({ signal }) => api<StreetMapped>(path!, { signal }),
    enabled: path !== null,
    retry: 1,
  });
}

/** Saves how shaded a walk really was, from 1 to 5. */
export function useRateWalk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: number }) =>
      api<{ id: string; shade_rating: number }>(`/api/walks/${id}/rating`, {
        method: "PUT",
        body: { rating },
      }),
    // One after the other, so the last one pressed is the one kept.
    scope: { id: "walk-rating" },
    onSuccess: ({ id, shade_rating }) =>
      queryClient.setQueryData<Walk[]>(walkKeys.all, (walks) =>
        walks?.map((walk) =>
          walk.id === id ? { ...walk, shade_rating } : walk,
        ),
      ),
  });
}
