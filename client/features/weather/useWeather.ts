import { weatherResponseSchema } from "@shared/schemas/weather";
import type { WeatherNow } from "../../lib/i18n/greetings";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/**
 * How it is outside, roughly where the person is (GET /api/weather), for
 * home's greeting: the weather's one word and the UV index. Null until it
 * answers.
 */
export function useWeather(): WeatherNow | null {
  const { data } = useQuery({
    queryKey: ["weather"],
    queryFn: async ({ signal }) =>
      weatherResponseSchema.parse(await api("/api/weather", { signal })),
    staleTime: 15 * 60 * 1000,
    retry: false,
  });
  return data
    ? { mood: data.mood, uv: data.uv ?? null, clouds: data.clouds ?? null }
    : null;
}
