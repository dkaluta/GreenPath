import type { AreaChallenges } from "@shared/schemas/areaChallenge";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/**
 * The challenges of the area around a point, when it is already mapped
 * (GET /api/challenges/area). Only for someone logged in: the progress is
 * theirs. The point is rounded to about 100 m, so walking about the same
 * street does not ask again.
 */
export function useAreaChallenges(point: { lat: number; lng: number } | null) {
  const { user } = useAuth();
  const lat = point ? point.lat.toFixed(3) : null;
  const lng = point ? point.lng.toFixed(3) : null;
  return useQuery({
    queryKey: ["challenges", "area", lat, lng],
    queryFn: ({ signal }) =>
      api<AreaChallenges>(
        `/api/challenges/area?${new URLSearchParams({ lat: lat!, lng: lng! }).toString()}`,
        { signal },
      ),
    enabled: !!user && lat !== null,
    staleTime: 5 * 60_000,
  });
}
