import type { StreetMapped } from "@shared/schemas/street";
import { treeCodeCentre } from "@shared/treeCode";
import type { Lang } from "../../lib/i18n/languages";
import type { Strings } from "../../lib/i18n/strings";

/*
 * The summary's line on the street of the walk's last tree: how much of it
 * people have checked. No browser code, so the phone app uses it too.
 */

/** The path to ask, for the last tree whose place is known; null if none. */
export function streetPath(
  trees: readonly { treeId?: string | null; tree_id?: string | null }[],
  lang: Lang,
): string | null {
  for (const tree of [...trees].reverse()) {
    const id = tree.treeId ?? tree.tree_id;
    const at = id ? treeCodeCentre(id) : null;
    if (at)
      return `/api/challenges/street?${new URLSearchParams({
        lat: at.lat.toFixed(6),
        lng: at.lng.toFixed(6),
        lang,
      }).toString()}`;
  }
  return null;
}

/** Names that already say what they are: "שדרות ירושלים", not "רח׳ שדרות". */
const OWN_KIND =
  /^(רחוב|רח׳|רח'|שדרות|שד׳|שד'|דרך|כיכר|סמטת|סמטה|סמ׳|מעלה|טיילת|גשר|شارع|شارِع|جادة|طريق|ساحة|درب|زقاق)(\s|$)/;

/**
 * The line in three parts, so the street's name can stand out; null while
 * nothing is known, or before the street has one whole percent.
 */
export function streetLine(
  data: StreetMapped | undefined,
  lang: Lang,
  t: Strings,
): [before: string, street: string, after: string] | null {
  if (!data?.street || data.share < 0.005) return null;
  const words = t.summary.street;
  const template = OWN_KIND.test(data.street) ? words.named : words.line;
  const [before = "", after = ""] = template.split("{street}");
  return [
    before,
    data.street,
    after.replace(
      "{percent}",
      new Intl.NumberFormat(lang, {
        style: "percent",
        maximumFractionDigits: 0,
      }).format(data.share),
    ),
  ];
}
