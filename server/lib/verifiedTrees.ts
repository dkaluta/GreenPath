import { treeCode, treeCodeCentre } from "@shared/treeCode";
import type { VerificationAnswer } from "@shared/schemas/verification";
import type { Bindings } from "../env";
import { findTrees } from "../routes/trees";
import { createAdminClient } from "./supabase";
import { dayInIsrael, EXPORT_LICENCE } from "./treeExport";

/*
 * Every verified tree as GeoJSON, for הסדנא לידע ציבורי: one point per tree,
 * from the checks people made on walks (tree_verifications) and the reports a
 * reviewer approved (tree_contributions). GET /api/export/verified-trees
 * serves it to the Hasadna's team; see docs/08-tree-contributions.markdown.
 *
 * A tree is verified when a reviewer approved a report of it, or when more
 * people photographed a tree there than found none (settle() below): one
 * nobody could name is a tree all the same, with an empty species. A new
 * tree also counts once a second person reported it. Each person counts once
 * a tree, by their latest answer.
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
  /** Not reviewed yet, but somebody else reported the same new tree. */
  seconded?: boolean;
};

export type VerifiedTree = {
  /** The מזעץ, as the national file names it. */
  "meta-tree-id": string;
  /** The scientific name people confirmed; empty when nobody named one. */
  species: string;
  /**
   * What the national data lacked: the tree itself ("new") or its species
   * ("identified": it had none, or another one). Otherwise "confirmed".
   */
  finding: "new" | "identified" | "confirmed";
  /**
   * What the national data calls it, "" if nothing; null for a new tree, or
   * when the tree was not found in our copy of the data.
   */
  "dataset-species": string | null;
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

/**
 * What people's latest answers about one tree come to. It is a tree when
 * more of them photographed one than found none, even when none could name
 * it; and it has a species when more of them said it is that one than that
 * it is not, and no other did as well.
 */
export function settle(
  answers: Iterable<{ answer: VerificationAnswer; species: string | null }>,
) {
  const count = { same: 0, different: 0, not_sure: 0, no_tree: 0 };
  const votes = new Map<string, number>();
  for (const { answer, species } of answers) {
    count[answer]++;
    if (!species || (answer !== "same" && answer !== "different")) continue;
    votes.set(
      species,
      (votes.get(species) ?? 0) + (answer === "same" ? 1 : -1),
    );
  }
  const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
  const named = first && first[1] > 0 && first[1] !== second?.[1];
  return {
    count,
    isTree: count.same + count.different > count.no_tree,
    species: named ? first[0] : null,
  };
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Pure, so it can be tested without a database. */
export function verifiedTrees(
  checks: CheckRow[],
  approved: ApprovedRow[],
  /** The national data's species by tree id; "" for a tree without one. */
  dataset: ReadonlyMap<string, string> = new Map(),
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
    const { count, isTree, species: byWalkers } = settle(answers.values());
    if (!report && !isTree) continue;

    const byReport =
      report &&
      (report.kind === "confirm"
        ? report.dataset_species
        : report.species || report.ai_species);
    times.sort();
    const species = byReport || byWalkers || "";
    const recorded = isNew ? null : (dataset.get(code) ?? null);
    features.push({
      type: "Feature",
      id: code,
      geometry: {
        type: "Point",
        coordinates: [round6(at.lng), round6(at.lat)],
      },
      properties: {
        "meta-tree-id": code,
        species,
        finding: isNew
          ? "new"
          : species && species.toLowerCase() !== recorded?.toLowerCase()
            ? "identified"
            : "confirmed",
        "dataset-species": recorded,
        "verified-by": report && !report.seconded ? "reviewer" : "walkers",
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
  type NewRow = ApprovedRow & {
    id: string;
    user_id: string;
    duplicate_of: string | null;
    status: string;
    ai_is_tree: boolean | null;
  };
  const report =
    "kind, tree_code, tree_id, lat, lng, dataset_species, species, ai_species, condition, captured_at";
  const [checks, approved, reported] = await Promise.all([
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
        .select(report)
        .eq("status", "approved")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
        .returns<ApprovedRow[]>(),
    ),
    all<NewRow>((from, to) =>
      db
        .from("tree_contributions")
        .select(`id, user_id, duplicate_of, status, ai_is_tree, ${report}`)
        .eq("kind", "new")
        .neq("status", "rejected")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
        .returns<NewRow[]>(),
    ),
  ]);
  const reports = [...approved, ...secondedTrees(reported)];
  return verifiedTrees(
    checks,
    reports,
    await datasetSpecies(env, [...checks, ...reports]),
  );
}

/**
 * The new trees no reviewer decided on that somebody else reported too: the
 * first report of each. Left out once a report of the same tree is approved,
 * or when recognition saw no tree in it.
 */
export function secondedTrees<
  T extends ApprovedRow & {
    id: string;
    user_id: string;
    duplicate_of: string | null;
    status: string;
    ai_is_tree: boolean | null;
  },
>(reported: T[]): ApprovedRow[] {
  return reported.flatMap((first) => {
    if (first.status !== "pending" || first.ai_is_tree === false) return [];
    const twins = reported.filter((row) => row.duplicate_of === first.id);
    if (twins.some((row) => row.status === "approved")) return [];
    if (!twins.some((row) => row.user_id !== first.user_id)) return [];
    const { kind, tree_code, tree_id, lat, lng, captured_at } = first;
    const { dataset_species, species, ai_species, condition } = first;
    return [
      {
        kind,
        tree_code,
        tree_id,
        lat,
        lng,
        dataset_species,
        species,
        ai_species,
        condition,
        captured_at,
        seconded: true,
      },
    ];
  });
}

/** Boxes of trees asked for at a time, and their side in degrees. */
const BOXES_AT_ONCE = 6;
const BOX_DEG = 0.005;

/** What our copy of the national data calls each of these trees. */
async function datasetSpecies(
  env: Bindings,
  rows: { tree_id: string | null; lat: number | null; lng: number | null }[],
): Promise<Map<string, string>> {
  const wanted = new Set<string>();
  const boxes = new Map<string, [number, number, number, number]>();
  for (const { tree_id, ...row } of rows) {
    if (!tree_id) continue;
    const at =
      treeCodeCentre(tree_id) ??
      (row.lat !== null && row.lng !== null
        ? { lat: row.lat, lng: row.lng }
        : null);
    if (!at) continue;
    wanted.add(tree_id);
    const x = Math.floor(at.lng / BOX_DEG);
    const y = Math.floor(at.lat / BOX_DEG);
    // A little over, for a tree on the line.
    boxes.set(`${x},${y}`, [
      x * BOX_DEG - 1e-5,
      y * BOX_DEG - 1e-5,
      (x + 1) * BOX_DEG + 1e-5,
      (y + 1) * BOX_DEG + 1e-5,
    ]);
  }
  const species = new Map<string, string>();
  const list = [...boxes.values()];
  for (let i = 0; i < list.length; i += BOXES_AT_ONCE) {
    const found = await Promise.all(
      list.slice(i, i + BOXES_AT_ONCE).map((box) => findTrees(env, box)),
    );
    for (const { trees } of found)
      for (const tree of trees)
        if (wanted.has(tree.id))
          species.set(
            tree.id,
            tree.species_en ?? tree.genus ?? tree.species_he ?? "",
          );
  }
  return species;
}
