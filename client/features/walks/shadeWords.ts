import type { Lang } from "../../lib/i18n/languages";
import type { Strings } from "../../lib/i18n/strings";
import { PARTLY_KNOWN } from "./walkShade";

/*
 * The lines under a finished walk's shade (screen 8, the summary): the
 * planned route's share beside the walked one, and how much of the walk
 * the walked share covers when part of it was off the route. No browser
 * code, so the phone app's walk card uses it too.
 */

export type ShadeReport = {
  /** The walked share of shade, 0 to 1, or null when none was measured. */
  walked: number | null;
  /** The planned route's share, or null when it is not known. */
  planned: number | null;
  /** How much of the walk the walked share covers, 0 to 1. */
  coverage: number;
};

export function shadeReportLines(
  lang: Lang,
  t: Strings,
  report: ShadeReport,
): string[] {
  const percent = new Intl.NumberFormat(lang, {
    style: "percent",
    maximumFractionDigits: 0,
  });
  const words = t.summary.walkedShade;
  const lines: string[] = [];
  if (report.planned !== null)
    lines.push(
      words.planned.replace("{percent}", percent.format(report.planned)),
    );
  if (report.walked === null) {
    // Only worth saying when there was a plan to compare with.
    if (report.planned !== null) lines.push(words.unknown);
  } else if (report.coverage < PARTLY_KNOWN) {
    lines.push(
      words.partly.replace("{percent}", percent.format(report.coverage)),
    );
  }
  return lines;
}
