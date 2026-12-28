/*
 * Days as people in Israel count them, whatever the server's clock is set
 * to: for the leaderboard's periods and the first check of the day.
 */

const TIME_ZONE = "Asia/Jerusalem";

const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
  weekday: "short",
});

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The wall-clock time in Israel at `ms`, as fields. */
export function israelTime(ms: number) {
  const out: Record<string, string> = {};
  for (const part of parts.formatToParts(new Date(ms)))
    out[part.type] = part.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    weekday: WEEKDAYS.indexOf(out.weekday),
    // As if Israel's wall clock were UTC: the difference is the offset.
    asUtc: Date.UTC(
      Number(out.year),
      Number(out.month) - 1,
      Number(out.day),
      Number(out.hour),
      Number(out.minute),
      Number(out.second),
    ),
  };
}

/** Midnight in Israel on that calendar day, as an instant. */
export function israelMidnight(year: number, month: number, day: number) {
  const wall = Date.UTC(year, month - 1, day);
  let utc = wall - (israelTime(wall).asUtc - wall);
  // Once more at the guess, in case the offset differs there (summer time).
  utc = wall - (israelTime(utc).asUtc - utc);
  return new Date(utc);
}

/** The last midnight in Israel before `ms`. */
export function startOfIsraelDay(ms: number) {
  const { year, month, day } = israelTime(ms);
  return israelMidnight(year, month, day);
}
