import type { NearbyContribution } from "@shared/schemas/contribution";
import type { Lang } from "../../lib/i18n/languages";
import type { Strings } from "../../lib/i18n/strings";

/*
 * Another angle of a tree someone already photographed (POST
 * /api/contributions/:id/photos). No browser code: the phone app's report
 * screen uses it too.
 */

/** Which report a tree near the pin already has, and the new trees reported. */
export function reportsAround(
  treeIds: string[],
  reports: NearbyContribution[],
) {
  const byTree = new Map<string, NearbyContribution>();
  for (const report of reports)
    if (report.tree_id && treeIds.includes(report.tree_id))
      byTree.set(report.tree_id, report);
  return {
    /** Per יע"ד tree id, the report of it, if any. */
    byTree,
    /** New trees someone reported here, that the dataset does not have. */
    newTrees: reports.filter((report) => report.kind === "new"),
  };
}

/** "תמונה אחת", "שתי תמונות", "3 תמונות", in the language's digits. */
export function photosWords(count: number, lang: Lang, t: Strings) {
  if (count === 1) return t.contribute.angle.onePhoto;
  if (count === 2) return t.contribute.angle.twoPhotos;
  return t.contribute.angle.photos.replace(
    "{count}",
    new Intl.NumberFormat(lang).format(count),
  );
}

/** The line under a tree that has a report: "כבר צולם · 2 תמונות". */
export function alreadyLine(
  report: NearbyContribution,
  lang: Lang,
  t: Strings,
) {
  if (!report.can_add) return t.contribute.angle.full;
  return t.contribute.angle.already.replace(
    "{photos}",
    photosWords(report.photos, lang, t),
  );
}
