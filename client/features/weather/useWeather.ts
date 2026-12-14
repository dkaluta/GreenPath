import {
  weatherResponseSchema,
  type WeatherMood,
} from "@shared/schemas/weather";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/**
 * How it is outside, roughly where the person is (GET /api/weather), for
 * home's greeting. Null until it answers, and when it cannot say.
 */
export function useWeather(): WeatherMood | null {
  const { data } = useQuery({
    queryKey: ["weather"],
    queryFn: async ({ signal }) =>
      weatherResponseSchema.parse(await api("/api/weather", { signal })),
    staleTime: 15 * 60 * 1000,
    retry: false,
  });
  return data?.mood ?? null;
}
