import { areaWords } from "@client/features/routes/areaWords";
import { useQuery } from "@tanstack/react-query";
import { getAreaChallenges } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { useLocation } from "@/map/location";

/**
 * The challenges of the area around the person, when it is already mapped
 * (GET /api/challenges/area), worded as on the web. Only signed in, and
 * only with the exact location if it was allowed before: nothing asks for
 * it here, and a town by IP is too rough for an area of 400 m.
 */
export function useAreaChallenges() {
  const auth = useAuth();
  const here = useLocation(auth.session !== null);
  const point =
    here.status === "found"
      ? {
          lat: Number(here.point.lat.toFixed(3)),
          lng: Number(here.point.lng.toFixed(3)),
        }
      : null;
  const area = useQuery({
    queryKey: ["challenges", "area", point?.lat, point?.lng],
    queryFn: ({ signal }) => getAreaChallenges(point!, signal),
    enabled: auth.session !== null && point !== null,
    staleTime: 5 * 60_000,
  });
  return area.data ? areaWords(area.data, t, LANG) : null;
}
