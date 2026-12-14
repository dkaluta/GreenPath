import type { WeatherMood } from "@shared/schemas/weather";
import { sunPosition } from "@shared/sun";

/** Rolled once per visit, so the greeting stays put while the page lives. */
const ROLL = Math.random();

type Greetings = {
  any: readonly string[];
  morning: readonly string[];
  evening: readonly string[];
  night: readonly string[];
  hot: readonly string[];
  rain: readonly string[];
  cold: readonly string[];
};

type Home = {
  greetings: Greetings;
  greetingsNamed: Greetings;
  greetingLines: Record<WeatherMood | "night" | "mild", string>;
};

/**
 * How it is outside: the weather's one word, the UV index and the cloud
 * cover (0 to 1, for the map's shadows), each null when unknown.
 */
export type WeatherNow = {
  mood: WeatherMood | null;
  uv: number | null;
  clouds?: number | null;
};

/** Where the sun is reckoned when the person's point is not known: the middle of the country. */
const ISRAEL = { lat: 31.8, lng: 34.9 };

/** From a UV index of 3 ("moderate"), shade is worth seeking. */
const STRONG_UV = 3;

/**
 * Without a UV index, the sun counts as strong from this high: in a clear
 * sky, about where the index reaches 3.
 */
const STRONG_SUN = (35 * Math.PI) / 180;

type PartOfDay = "morning" | "evening" | "night";

/** The part of the day an hour belongs to, if it has hellos of its own. */
export function partOfDay(hour: number): PartOfDay | null {
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 17 && hour < 22) return "evening";
  if (hour >= 22 || hour < 5) return "night";
  return null;
}

/**
 * Home's greeting: one of the language's own hellos (strings.ts
 * `home.greetings`: each language its own lists, not translations of one
 * another). Drawn from the ones for any time, the hour's, and the
 * weather's (GET /api/weather; null when unknown), with the person's name
 * when they are signed in. The same pick for the whole visit; `now` and
 * `roll` (0 to 1) are for tests.
 */
export function greetingFor(
  home: Home,
  name: string | null,
  mood: WeatherMood | null = null,
  now: Date = new Date(),
  roll = ROLL,
): string {
  const lists = name ? home.greetingsNamed : home.greetings;
  const part = partOfDay(now.getHours());
  // The weather matters by day; at night the hour says it.
  const weather =
    part !== "night" && (mood === "hot" || mood === "rain" || mood === "cold")
      ? lists[mood]
      : [];
  const pool = [...weather, ...(part ? lists[part] : []), ...lists.any];
  const text = pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))]!;
  // Filled here, not with walks/format's fill, so the phone can use this too.
  return name ? text.replace("{name}", name) : text;
}

/**
 * The line under the greeting. Night's once the sun is down (where the
 * person is, else mid-Israel), else the weather's; in clear weather "the
 * sun is strong" only while it is, by the UV index (WeatherKit) or, without
 * one, by how high the sun is, and a milder line when it is not.
 */
export function greetingLineFor(
  home: Home,
  weather: WeatherNow | null = null,
  now: Date = new Date(),
  point: { lat: number; lng: number } | null = null,
): string {
  const { lat, lng } = point ?? ISRAEL;
  const { altitude } = sunPosition(now, lat, lng);
  if (altitude < 0) return home.greetingLines.night;
  const mood = weather?.mood ?? "clear";
  if (mood !== "clear") return home.greetingLines[mood];
  const strong =
    weather?.uv != null ? weather.uv >= STRONG_UV : altitude >= STRONG_SUN;
  return strong ? home.greetingLines.clear : home.greetingLines.mild;
}
