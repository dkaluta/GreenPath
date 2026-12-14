import { inIsraelBounds } from "@shared/schemas/where";
import type { WeatherResponse } from "@shared/schemas/weather";
import { Hono } from "hono";
import type { AppEnv, Bindings } from "../env";
import { moodOf } from "@shared/weather";
import {
  currentWeather,
  type WeatherKitConfig,
} from "../lib/weather/weatherkit";

/*
 * GET /api/weather - how it is outside where the request comes from, for
 * home's greeting. Public. The point is the one /api/where reads (Cloudflare's
 * guess from the IP address), rounded to a tenth of a degree (about 10 km)
 * before Apple's WeatherKit is asked, so Apple gets a district, not a
 * person, and nearby people share one answer, kept 15 minutes. Without the
 * WeatherKit secrets, no guess, or no answer: { mood: null }, and the
 * greeting goes by the hour alone. See docs/11-weather.markdown.
 */

type GeoFields = { latitude?: string; longitude?: string };

const KEEP_SECONDS = 15 * 60;
const TIMEOUT_MS = 3000;

export function weatherKitConfig(
  env: Partial<Bindings>,
): WeatherKitConfig | null {
  const {
    WEATHERKIT_KEY,
    WEATHERKIT_KEY_ID,
    WEATHERKIT_TEAM_ID,
    WEATHERKIT_SERVICE_ID,
  } = env;
  if (
    !WEATHERKIT_KEY ||
    !WEATHERKIT_KEY_ID ||
    !WEATHERKIT_TEAM_ID ||
    !WEATHERKIT_SERVICE_ID
  )
    return null;
  return {
    key: WEATHERKIT_KEY,
    keyId: WEATHERKIT_KEY_ID,
    teamId: WEATHERKIT_TEAM_ID,
    serviceId: WEATHERKIT_SERVICE_ID,
  };
}

/** A tenth of a degree: about 11 km north–south, 9 km east–west here. */
export const roundPoint = ({ lat, lng }: { lat: number; lng: number }) => ({
  lat: Math.round(lat * 10) / 10,
  lng: Math.round(lng * 10) / 10,
});

export const weather = new Hono<AppEnv>().get("/", async (c) => {
  const answer = (body: WeatherResponse) => {
    c.header("Cache-Control", `private, max-age=${KEEP_SECONDS}`);
    return c.json(body);
  };
  const config = weatherKitConfig(c.env ?? {});
  const cf = (c.req.raw as Request & { cf?: GeoFields }).cf;
  const lat = Number(cf?.latitude);
  const lng = Number(cf?.longitude);
  if (
    !config ||
    cf?.latitude === undefined ||
    cf?.longitude === undefined ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    !inIsraelBounds({ lat, lng })
  )
    return answer({ mood: null });

  const point = roundPoint({ lat, lng });
  // Shared by everyone in the same tenth of a degree.
  const cacheKey = new Request(
    `https://weather.greenpath.internal/${point.lat}/${point.lng}`,
  );
  const cache =
    typeof caches === "undefined" ? null : await caches.open("weather");
  const kept = await cache?.match(cacheKey);
  if (kept) return answer((await kept.json()) as WeatherResponse);

  try {
    const now = await currentWeather(
      config,
      point,
      AbortSignal.timeout(TIMEOUT_MS),
    );
    const body: WeatherResponse = {
      mood: now ? moodOf(now) : null,
      uv: now?.uvIndex ?? null,
      clouds: now?.cloudCover ?? null,
    };
    if (now && cache) {
      const keeping = cache.put(
        cacheKey,
        new Response(JSON.stringify(body), {
          headers: { "Cache-Control": `max-age=${KEEP_SECONDS}` },
        }),
      );
      try {
        c.executionCtx.waitUntil(keeping);
      } catch {
        await keeping; // No execution context, as in tests.
      }
    }
    return answer(body);
  } catch {
    return answer({ mood: null });
  }
});
