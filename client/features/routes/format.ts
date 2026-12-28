import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { routeWords } from "./words";

/*
 * Numbers on the route screens, in the page's language. The rules are in
 * ./words.ts, shared with the phone app.
 */

export const {
  formatDuration,
  formatDistance,
  formatMoment,
  formatShade,
  formatClimb,
  formatSunny,
  formatTimeInShade,
  formatNewTrees,
  formatGentle,
  formatTrees,
  formatWalkValue,
  formatStep,
} = routeWords(LANG, t);
