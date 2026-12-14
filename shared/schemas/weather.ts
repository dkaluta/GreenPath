import { z } from "zod";

/*
 * The weather where the person roughly is, as GET /api/weather answers it,
 * boiled down to what home's greeting needs: one word for how it is
 * outside. From Apple's WeatherKit (server/lib/weather/weatherkit.ts), for
 * the city-level point Cloudflare guesses from the IP address, as
 * /api/where gives it. Null when there is no key, no guess, or no answer.
 */

export const weatherMoodSchema = z.enum([
  "hot",
  "rain",
  "cloudy",
  "cold",
  "clear",
]);

export type WeatherMood = z.infer<typeof weatherMoodSchema>;

export const weatherResponseSchema = z.object({
  mood: weatherMoodSchema.nullable(),
});

export type WeatherResponse = z.infer<typeof weatherResponseSchema>;
