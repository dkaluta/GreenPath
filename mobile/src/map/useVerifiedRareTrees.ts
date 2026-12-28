import { useQuery } from "@tanstack/react-query";
import { getCollection } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const NONE: string[] = [];

/**
 * The rare trees the person has verified, by id: the only ones the map may
 * show as rare, as on the web (client/features/collection/hooks.ts). None
 * while signed out or not loaded.
 */
export function useVerifiedRareTrees(): string[] {
  const { session } = useAuth();
  const { data } = useQuery({
    queryKey: ["collection", session?.user.id],
    queryFn: ({ signal }) => getCollection(signal),
    enabled: session !== null,
  });
  return data?.rare_trees ?? NONE;
}
