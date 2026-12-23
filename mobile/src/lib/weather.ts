import type { WeatherNow } from "@client/lib/i18n/greetings";
import { moodOf, type CurrentWeather } from "@shared/weather";
import type { LatLng } from "@shared/schemas/route";
import { requireOptionalNativeModule } from "expo";
import { useQuery } from "@tanstack/react-query";
import { getWeather } from "./api";

/*
 * How it is outside, for home's greeting. On the iPhone, Apple's WeatherKit
 * on the device (modules/weather), for where the phone is: exact once the
 * person has allowed their location, else where their IP address roughly
 * is. Without a point, or if WeatherKit does not answer, our server's
 * GET /api/weather, which asks WeatherKit by IP. The map credits name
 * Apple Weather, as Apple asks. See docs/11-weather.markdown.
 */

const Weather = requireOptionalNativeModule<{
  current(lat: number, lng: number): Promise<CurrentWeather>;
  attribution(): Promise<WeatherMark>;
}>("Weather");

/** WeatherKit's attribution (WeatherService.attribution). */
export type WeatherMark = {
  /** The combined mark for light backgrounds: Apple's logo and "Weather". */
  lightMark: string;
  darkMark: string;
  /** The page of its data sources, which the mark links to. */
  legalPage: string;
  serviceName: string;
};

const KEEP_MS = 15 * 60 * 1000;

/** A tenth of a degree (about 10 km): the weather is the same, and moving a street over asks nothing new. */
const tenth = (value: number) => Math.round(value * 10) / 10;

async function weatherAt(
  point: LatLng | null,
  signal: AbortSignal,
): Promise<WeatherNow> {
  if (Weather && point) {
    try {
      const now = await Weather.current(point.lat, point.lng);
      return {
        mood: moodOf(now),
        uv: now.uvIndex ?? null,
        clouds: now.cloudCover ?? null,
      };
    } catch {
      // No WeatherKit for this build or right now: ask the server instead.
    }
  }
  const { mood, uv, clouds } = await getWeather(signal);
  return { mood, uv: uv ?? null, clouds: clouds ?? null };
}

/**
 * The weather's one word and the UV index, or null until known and when
 * nobody can say.
 */
export function useWeatherNow(point: LatLng | null): WeatherNow | null {
  const near = point ? { lat: tenth(point.lat), lng: tenth(point.lng) } : null;
  const { data } = useQuery({
    queryKey: ["weather", near?.lat ?? null, near?.lng ?? null],
    queryFn: ({ signal }) => weatherAt(near, signal),
    staleTime: KEEP_MS,
    retry: false,
  });
  return data ?? null;
}

/**
 * WeatherKit's own mark, from WeatherKit on the iPhone, or null until known
 * and where there is none (Android, or no answer).
 */
export function useWeatherMark(): WeatherMark | null {
  const { data } = useQuery({
    queryKey: ["weather-mark"],
    queryFn: () => (Weather ? Weather.attribution() : null),
    staleTime: Infinity,
    retry: false,
  });
  return data ?? null;
}
