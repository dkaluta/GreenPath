import type { Award } from "@shared/schemas/points";
import type { Lang } from "../../lib/i18n/languages";
import type { Strings } from "../../lib/i18n/strings";

/**
 * What something earned in one line, for a toast or a thanks: the points
 * now, and the ones still to come. Nothing when there is nothing to say.
 * The phone app uses it too, so the language comes from the caller.
 */
export function awardLine(
  award: Award | null | undefined,
  lang: Lang,
  t: Strings,
): string | undefined {
  if (!award) return undefined;
  if (award.blocked) return t.points.blocked[award.blocked];
  if (!award.points) return undefined;
  const count = (text: string, n: number) =>
    text.replace("{count}", new Intl.NumberFormat(lang).format(n));
  const now = count(t.points.now, award.points);
  return award.later ? `${now}, ${count(t.points.later, award.later)}` : now;
}
