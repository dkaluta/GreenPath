import {
  ACCESS_CONFIRMED_BY,
  isAccessPhrase,
  type AccessPhrase,
} from "@shared/schemas/access";
import type { Route } from "@shared/schemas/route";
import type { Strings } from "../../lib/i18n/strings";
import type { Line } from "../routes/progress";

/*
 * The words of access phrases (shared/schemas/access.ts), for the web and
 * the phone: the phrase in the reader's language, how many said it, and
 * the line a step-free route shows for the ones by the way.
 */

/** The phrase in the language, or null for one from a newer app. */
export function accessText(t: Strings, phrase: string): string | null {
  return isAccessPhrase(phrase)
    ? t.stories.access.phrases[phrase as AccessPhrase]
    : null;
}

const count = (lang: string, n: number) =>
  new Intl.NumberFormat(lang).format(n);

/** "3 said so". */
export function peopleLine(t: Strings, people: number, lang: string) {
  const forms = t.stories.access.people;
  return people === 1
    ? forms.one
    : forms.other.replace("{count}", count(lang, people));
}

/** Whether routes use it yet, or how many it takes. */
export function confirmLine(t: Strings, confirmed: boolean, lang: string) {
  return confirmed
    ? t.stories.access.confirmed
    : t.stories.access.waiting.replace(
        "{count}",
        count(lang, ACCESS_CONFIRMED_BY),
      );
}

/** The phrases by a route that this app knows, in walking order. */
export function routeAccessNotes(route: Route) {
  return (route.access_notes ?? []).filter((note) =>
    isAccessPhrase(note.phrase),
  );
}

/**
 * "2 notes about the pavement on the way", for a step-free route's card;
 * null when there are none (or the server did not say).
 */
export function accessSummary(t: Strings, route: Route, lang: string) {
  const n = routeAccessNotes(route).length;
  if (n === 0) return null;
  const forms = t.hills.access;
  return n === 1 ? forms.one : forms.other.replace("{count}", count(lang, n));
}

/** One warning: "Roots lift the pavement · 2 said so · not confirmed yet". */
export function accessNoteLine(
  t: Strings,
  note: NonNullable<Route["access_notes"]>[number],
  lang: string,
) {
  const text = accessText(t, note.phrase);
  if (!text) return null;
  const parts = [
    text,
    t.hills.access.people.replace("{count}", count(lang, note.people)),
  ];
  if (!note.confirmed) parts.push(t.hills.access.unconfirmed);
  return parts.join(" · ");
}

/** While walking, a note is said this many metres before its stretch. */
export const ACCESS_AHEAD_M = 80;

/**
 * The next note about the pavement while walking a step-free route: the
 * first whose stretch is less than ACCESS_AHEAD_M ahead, or under foot,
 * with the metres to it (0 on it). Null when none is that close.
 */
export function accessAhead(
  t: Strings,
  route: Route,
  line: Line,
  along: number,
): { text: string; m: number } | null {
  for (const note of routeAccessNotes(route)) {
    const from = line.along[note.segment];
    const to = line.along[note.segment + 1];
    if (from === undefined || to === undefined) continue;
    if (along > to || from - along > ACCESS_AHEAD_M) continue;
    const text = accessText(t, note.phrase);
    if (text) return { text, m: Math.max(0, from - along) };
  }
  return null;
}
