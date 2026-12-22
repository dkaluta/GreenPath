import type { Strings } from "../../lib/i18n/strings";

/*
 * The small line under the time left while walking (review feedback:
 * "small moments on the walk"): how close the next tree is, a kilometre
 * walked, halfway, how many trees were checked; on a step-free walk, a
 * note about the pavement just ahead comes before all of them
 * (features/access/words.ts accessAhead). One line at a time, the
 * nearest thing first, and nothing about shade, which the walk's summary
 * tells. No browser code: the phone app's guidance uses it too.
 */

/** A tree this close ahead is counted down ("עוד 100 מ׳ לעץ הבא"). */
export const NEAR_TREE_M = 300;
/** The last stretch: "כמעט שם". */
export const ALMOST_M = 150;
/** How long "1 ק״מ כבר מאחוריך" stays after the mark. */
export const MARK_WINDOW_M = 60;
/** Halfway is said on walks at least this long... */
export const HALFWAY_MIN_M = 800;
/** ...within this many metres of the middle. */
export const HALFWAY_WINDOW_M = 40;

export type MomentInput = {
  /** Metres walked along the route. */
  along: number;
  /** The route's length in metres. */
  total: number;
  /** Metres along the route to the next tree ahead, if there is one. */
  nextTreeM: number | null;
  /** Trees checked so far on this walk. */
  checked: number;
  arrived: boolean;
  /** A note about the pavement just ahead, in words, and the metres to it. */
  accessAhead?: { text: string; m: number } | null;
};

type Words = {
  formatDistance: (m: number) => string;
  formatCount: (n: number) => string;
};

/** Counted down in round numbers: 10 m steps close up, 50 m further. */
export function roundAhead(m: number) {
  const step = m < 100 ? 10 : 50;
  return Math.max(step, Math.round(m / step) * step);
}

export function walkMoment(
  input: MomentInput,
  t: Strings,
  words: Words,
): string | null {
  const m = t.screens.navigate.moments;
  const { along, total, nextTreeM, checked } = input;
  if (input.arrived || total <= 0) return null;
  const left = total - along;

  if (input.accessAhead)
    return input.accessAhead.m < 10
      ? fill(m.accessHere, { phrase: input.accessAhead.text })
      : fill(m.accessAhead, {
          phrase: input.accessAhead.text,
          distance: words.formatDistance(roundAhead(input.accessAhead.m)),
        });

  if (nextTreeM !== null && nextTreeM <= NEAR_TREE_M)
    return m.nextTree.replace(
      "{distance}",
      words.formatDistance(roundAhead(nextTreeM)),
    );
  if (left <= ALMOST_M)
    return m.almost.replace(
      "{distance}",
      words.formatDistance(roundAhead(left)),
    );
  const km = Math.floor(along / 1000);
  if (km >= 1 && along - km * 1000 < MARK_WINDOW_M)
    return m.behind.replace("{distance}", words.formatDistance(km * 1000));
  if (total >= HALFWAY_MIN_M && Math.abs(along - total / 2) < HALFWAY_WINDOW_M)
    return m.halfway;
  if (checked > 0)
    return checked === 1
      ? m.checked.one
      : m.checked.other.replace("{count}", words.formatCount(checked));
  if (nextTreeM !== null)
    return m.nextTreeFar.replace(
      "{distance}",
      words.formatDistance(roundAhead(nextTreeM)),
    );
  return null;
}

function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
}
