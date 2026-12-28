import { treeCode, treeCodeCentre } from "@shared/treeCode";
import type { VerificationAnswer } from "@shared/schemas/verification";
import type { Bindings } from "../env";
import { createAdminClient } from "./supabase";
import { dayInIsrael, EXPORT_LICENCE } from "./treeExport";

/*
 * Every verified tree as GeoJSON, for הסדנא לידע ציבורי: one point per tree,
 * from the checks people made on walks (tree_verifications) and the reports a
 * reviewer approved (tree_contributions). GET /api/export/verified-trees
 * serves it to the Hasadna's team; see docs/08-tree-contributions.markdown.
 *
 * A tree is verified when a reviewer approved a report of it, or when more
 * people said "yes, that is the tree" than said it is another or is gone.
 * Each person counts once a tree, by their latest answer.
 *
 * As with the reports' export, nothing says who checked a tree or when they
 * walked there: counts and days only. User ids are read to count people and
 * go no further than verifiedTrees().
 */

export type CheckRow = {
  user_id: string;
  tree_id: string | null;
  lat: number | null;
  lng: number | null;
  species: string | null;
  answer: VerificationAnswer;
  created_at: string;
};

export type ApprovedRow = {
  kind: "confirm" | "update" | "new";
  tree_code: string | null;
  tree_id: string | null;
  lat: number;
  lng: number;
  dataset_species: string | null;
  species: string | null;
  ai_species: string | null;
  condition: string | null;
  captured_at: string;
};

export type VerifiedTree = {
  /** The מזעץ, as the national file names it. */
  "meta-tree-id": string;
  /** The scientific name people confirmed; empty when nobody named one. */
  species: string;
  /** Who settled it: a reviewer's approval, or the walkers' answers. */
  "verified-by": "reviewer" | "walkers";
  /** True for a tree the national data did not have. */
  "new-tree": boolean;
  condition: string;
  "people-same": number;
  "people-different": number;
  "people-not-sure": number;
  "people-no-tree": number;
  "first-checked": string;
  "last-checked": string;
  "meta-source": "GreenPath";
};

export type VerifiedTreesGeoJson = {
  type: "FeatureCollection";
  licence: string;
  features: {
    type: "Feature";
    id: string;
    geometry: { type: "Point"; coordinates: [number, number] };
    properties: VerifiedTree;
  }[];
};

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Pure, so it can be tested without a database. */
export function verifiedTrees(
  checks: CheckRow[],
  approved: ApprovedRow[],
): VerifiedTreesGeoJson {
  type Entry = {
    at: { lat: number; lng: number } | null;
    /** Each person's latest answer. */
    answers: Map<string, CheckRow>;
    report: ApprovedRow | null;
    isNew: boolean;
    times: string[];
  };
  const trees = new Map<string, Entry>();
  const entryFor = (
    code: string,
    row: { lat: number | null; lng: number | null },
  ) => {
    let entry = trees.get(code);
    if (!entry) {
      // Where the code says the tree is; what was sent, for any other id.
      const at =
        treeCodeCentre(code) ??
        (row.lat !== null && row.lng !== null
          ? { lat: row.lat, lng: row.lng }
          : null);
      entry = { at, answers: new Map(), report: null, isNew: false, times: [] };
      trees.set(code, entry);
    }
    return entry;
  };

  for (const row of checks) {
    const code =
      row.tree_id ??
      (row.lat !== null && row.lng !== null
        ? treeCode(row.lat, row.lng)
        : null);
    if (!code) continue;
    const entry = entryFor(code, row);
    const earlier = entry.answers.get(row.user_id);
    if (!earlier || earlier.created_at < row.created_at)
      entry.answers.set(row.user_id, row);
    entry.times.push(row.created_at);
  }
  for (const row of approved) {
    const entry = entryFor(
      row.tree_id ?? row.tree_code ?? treeCode(row.lat, row.lng),
      row,
    );
    if (!entry.report || entry.report.captured_at < row.captured_at)
      entry.report = row;
    entry.isNew ||= row.kind === "new";
    entry.times.push(row.captured_at);
  }

  const features: VerifiedTreesGeoJson["features"] = [];
  for (const [code, { at, answers, report, isNew, times }] of trees) {
    if (!at) continue;
    const count = { same: 0, different: 0, not_sure: 0, no_tree: 0 };
    const named = new Map<string, number>();
    for (const row of answers.values()) {
      count[row.answer]++;
      if (row.answer === "same" && row.species)
        named.set(row.species, (named.get(row.species) ?? 0) + 1);
    }
    if (!report && count.same <= count.different + count.no_tree) continue;

    const byWalkers = [...named].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )[0]?.[0];
    const byReport =
      report &&
      (report.kind === "confirm"
        ? report.dataset_species
        : report.species || report.ai_species);
    times.sort();
    features.push({
      type: "Feature",
      id: code,
      geometry: {
        type: "Point",
        coordinates: [round6(at.lng), round6(at.lat)],
      },
      properties: {
        "meta-tree-id": code,
        species: byReport || byWalkers || "",
        "verified-by": report ? "reviewer" : "walkers",
        "new-tree": isNew,
        condition: report?.condition ?? "",
        "people-same": count.same,
        "people-different": count.different,
        "people-not-sure": count.not_sure,
        "people-no-tree": count.no_tree,
        "first-checked": dayInIsrael(times[0]),
        "last-checked": dayInIsrael(times[times.length - 1]),
        "meta-source": "GreenPath",
      },
    });
  }
  features.sort((a, b) => a.id.localeCompare(b.id));
  return { type: "FeatureCollection", licence: EXPORT_LICENCE, features };
}

const PAGE = 1000;

/** Reads every check and approved report, a page at a time. */
export async function loadVerifiedTrees(
  env: Bindings,
): Promise<VerifiedTreesGeoJson> {
  const db = createAdminClient(env);
  const all = async <T>(
    page: (
      from: number,
      to: number,
    ) => PromiseLike<{ data: T[] | null; error: unknown }>,
  ) => {
    const rows: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await page(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if ((data ?? []).length < PAGE) return rows;
    }
  };
  const [checks, approved] = await Promise.all([
    all<CheckRow>((from, to) =>
      db
        .from("tree_verifications")
        .select("user_id, tree_id, lat, lng, species, answer, created_at")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
        .returns<CheckRow[]>(),
    ),
    all<ApprovedRow>((from, to) =>
      db
        .from("tree_contributions")
        .select(
          "kind, tree_code, tree_id, lat, lng, dataset_species, species, ai_species, condition, captured_at",
        )
        .eq("status", "approved")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
        .returns<ApprovedRow[]>(),
    ),
  ]);
  return verifiedTrees(checks, approved);
}
