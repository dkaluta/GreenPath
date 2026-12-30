import type { PointsHistory } from "@shared/schemas/points";
import type { Collection } from "@shared/schemas/verification";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { theDemoGarden } from "../demo/garden";
import { useDemoMode } from "../demo/mode";

export const collectionKeys = { all: ["collection"] as const };

/** The species the logged-in person has collected, and the streets helped. */
export function useCollection({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: collectionKeys.all,
    queryFn: () => api<Collection>("/api/collection"),
    enabled,
  });
}

/** Where the person's points came from, and their photos, latest first. */
export function usePointsHistory() {
  const { user } = useAuth();
  return useQuery({
    // Under the collection's key: whatever changes that changes this.
    queryKey: [...collectionKeys.all, "points", user?.id],
    queryFn: ({ signal }) =>
      api<PointsHistory>("/api/collection/points", { signal }),
    enabled: Boolean(user),
  });
}

/**
 * What the garden's screens show: the person's collection, or in demo mode
 * the made-up one (features/demo/garden.ts). Anything that counts, such as
 * what a check adds, takes `useCollection`.
 */
export function useShownCollection(options: { enabled?: boolean } = {}) {
  const demo = useDemoMode();
  const real = useCollection(options);
  return demo ? shown(theDemoGarden().collection, real.refetch) : real;
}

/** The points' history to show, made up in demo mode as the garden is. */
export function useShownPoints() {
  const demo = useDemoMode();
  const real = usePointsHistory();
  return demo ? shown(theDemoGarden().points, real.refetch) : real;
}

const shown = <T, R>(data: T, refetch: R) => ({
  data,
  refetch,
  isPending: false as const,
  isError: false as const,
});

const NONE: string[] = [];

/**
 * The rare trees the person has verified, by id: the only ones the map may
 * show as rare. None while logged out or not loaded.
 */
export function useVerifiedRareTrees(): string[] {
  const { user } = useAuth();
  const { data } = useCollection({ enabled: Boolean(user) });
  return data?.rare_trees ?? NONE;
}

/**
 * Deletes one of the person's own sent photos, and the check or report it
 * was sent with (DELETE /api/collection/photos). The garden is counted
 * from those, so it loads again.
 */
export function useDeletePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (path: string) =>
      api("/api/collection/photos", { method: "DELETE", body: { path } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: collectionKeys.all });
    },
  });
}
