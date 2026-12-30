import { theDemoGarden } from "@client/features/demo/garden";
import { useDemoMode } from "@client/features/demo/mode";
import { useQuery } from "@tanstack/react-query";
import { getCollection } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/**
 * What the garden and the avatar show: the person's collection, or in demo
 * mode the made-up one (client/features/demo/garden.ts), as on the web.
 */
export function useShownCollection() {
  const demo = useDemoMode();
  const { session } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["collection", session?.user.id],
    queryFn: ({ signal }) => getCollection(signal),
    enabled: session !== null,
  });
  return demo
    ? {
        data: theDemoGarden().collection,
        isLoading: false,
        isError: false,
        refetch,
      }
    : { data, isLoading, isError, refetch };
}
