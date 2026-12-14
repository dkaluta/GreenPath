import type { WeatherMood } from "@shared/schemas/weather";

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
  greetingLines: Record<WeatherMood | "night", string>;
};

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

/** The line under the greeting: night's after dark, else the weather's. */
export function greetingLineFor(
  home: Home,
  mood: WeatherMood | null = null,
  now: Date = new Date(),
): string {
  if (partOfDay(now.getHours()) === "night") return home.greetingLines.night;
  return home.greetingLines[mood ?? "clear"];
}
