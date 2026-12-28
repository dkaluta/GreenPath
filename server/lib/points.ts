import {
  AGAIN_DAYS,
  BOX_ONE_IN,
  BOX_POINTS,
  POINTS,
  RARE_TIMES,
  REMOTE_DAYS,
  SAME_TREE_DAYS,
  WALK_MIN_M,
  type Earned,
} from "@shared/points";
import { rarityFrom } from "@shared/rarity";
import { metresBetween } from "@shared/schemas/contribution";
import type { createAdminClient } from "./supabase";

/*
 * A person's points (shared/points.ts), counted afresh from their stored
 * rows and from when others checked the same trees. A rejected report, or a
 * deleted photo, is simply no longer there to count.
 *
 * Of other people only the tree, the time and the answer are read, and none
 * of it leaves the server.
 */

/** A check of a tree on the map, or a photo report that confirms or updates one. */
export type CheckRow = {
  id: string;
  tree_id: string | null;
  /** Null when the answer gave the garden no species. */
  species: string | null;
  /** The map has a tree here and there is none. */
  no_tree: boolean;
  rarity: string | null;
  created_at: string;
};
export type NewTreeRow = {
  id: string;
  rarity: string | null;
  /** A reviewer approved it, or somebody else reported the same tree. */
  confirmed: boolean;
  species: string | null;
  created_at: string;
};
export type NoShadeRow = { lat: number; lng: number; created_at: string };
export type WalkRow = { distance_m: number };
/** Anyone's check of one of the person's trees. */
export type TreeHistoryRow = {
  tree_id: string;
  mine: boolean;
  no_tree: boolean;
  created_at: string;
};

export type PointsInput = {
  checks: CheckRow[];
  newTrees: NewTreeRow[];
  history: TreeHistoryRow[];
  noShade: NoShadeRow[];
  othersNoShade: NoShadeRow[];
  walks: WalkRow[];
};

const DAY_MS = 86_400_000;
/** Two reports of missing shade this close are about the same spot. */
const SAME_SPOT_M = 30;

const israelDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jerusalem",
});

/**
 * What the surprise box of a check holds: 0 for most. From the check's
 * random id, so it is the same whenever the points are counted, and nobody
 * can tell before the check is saved.
 */
export function boxOf(id: string): number {
  // FNV-1a, with a last mix so its low bits are even.
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++)
    hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash = (hash ^ (hash >>> 13)) >>> 0;
  if (hash % BOX_ONE_IN !== 0) return 0;
  return BOX_POINTS[Math.floor(hash / BOX_ONE_IN) % BOX_POINTS.length];
}

/** Pure, so it can be tested without a database. */
export function countPoints(input: PointsInput) {
  const byTree = new Map<string, (TreeHistoryRow & { time: number })[]>();
  for (const row of input.history) {
    const list = byTree.get(row.tree_id) ?? [];
    list.push({ ...row, time: Date.parse(row.created_at) });
    byTree.set(row.tree_id, list);
  }

  const earned = new Map<string, Earned>();
  let total = 0;
  const garden = new Set<string>();
  const days = new Set<string>();
  /** When each tree last paid this person. */
  const paid = new Map<string, number>();

  const rows = [
    ...input.checks.map((row) => ({ ...row, isNew: false as const })),
    ...input.newTrees.map((row) => ({ ...row, isNew: true as const })),
  ].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

  for (const row of rows) {
    const time = Date.parse(row.created_at);
    const rare = rarityFrom(row.rarity) !== null;

    if (row.isNew) {
      const points =
        POINTS.newTree + (row.confirmed ? POINTS.newTreeConfirmed : 0);
      total += rare ? points * RARE_TIMES : points;
      if (row.species) garden.add(row.species);
      continue;
    }

    const parts: Earned["parts"] = [];
    const seen = row.tree_id ? (byTree.get(row.tree_id) ?? []) : [];
    const last = row.tree_id ? paid.get(row.tree_id) : undefined;
    const tooSoon = last !== undefined && time - last < SAME_TREE_DAYS * DAY_MS;

    if (tooSoon) {
      // Nothing for the same tree again so soon.
    } else if (row.no_tree) {
      const others = seen.filter((other) => !other.mine);
      const agreed = others.some((other) => other.no_tree);
      // Somebody photographed it there afterwards: the report was wrong.
      const wrong =
        !agreed && others.some((other) => !other.no_tree && other.time > time);
      if (!wrong)
        parts.push({
          part: "noTree",
          points: POINTS.noTree + (agreed ? POINTS.noTreeConfirmed : 0),
        });
    } else {
      const before = seen
        .filter((other) => !other.no_tree && other.time < time)
        .map((other) => other.time);
      const since = before.length ? time - Math.max(...before) : null;
      const recent = since !== null && since < AGAIN_DAYS * DAY_MS;
      parts.push(
        recent
          ? { part: "again", points: POINTS.again }
          : { part: "check", points: POINTS.check },
      );
      // Without the tree's id nobody can say it was the first.
      if (since === null && row.tree_id)
        parts.push({ part: "first", points: POINTS.first });
      if (row.species && !garden.has(row.species))
        parts.push({ part: "species", points: POINTS.species });
      if (since !== null && since >= REMOTE_DAYS * DAY_MS)
        parts.push({ part: "remote", points: POINTS.remote });
      const day = israelDay.format(time);
      if (!days.has(day)) parts.push({ part: "day", points: POINTS.day });
      days.add(day);

      if (rare) {
        const sum = parts.reduce((all, { points }) => all + points, 0);
        parts.push({ part: "rare", points: sum * (RARE_TIMES - 1) });
      }
      const box = boxOf(row.id);
      if (box) parts.push({ part: "box", points: box });
    }

    if (row.species) garden.add(row.species);
    if (row.tree_id && parts.length > 0) paid.set(row.tree_id, time);
    const sum = parts.reduce((all, { points }) => all + points, 0);
    earned.set(row.id, { total: sum, parts });
    total += sum;
  }

  // One spot without shade, once in SAME_TREE_DAYS.
  const spots: NoShadeRow[] = [];
  for (const row of [...input.noShade].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
  )) {
    const near = (other: NoShadeRow) =>
      metresBetween(other, row) <= SAME_SPOT_M;
    const time = Date.parse(row.created_at);
    if (
      spots.some(
        (spot) =>
          near(spot) &&
          time - Date.parse(spot.created_at) < SAME_TREE_DAYS * DAY_MS,
      )
    )
      continue;
    spots.push(row);
    total +=
      POINTS.noShade +
      (input.othersNoShade.some(near) ? POINTS.noShadeConfirmed : 0);
  }

  total +=
    POINTS.walk *
    input.walks.filter((walk) => walk.distance_m >= WALK_MIN_M).length;

  return { total, earned };
}

/** Plenty for one person; keeps a runaway account from costing a lot. */
const ROW_LIMIT = 5000;
/** Ids in one query's address. */
const CHUNK = 100;

type Db = ReturnType<typeof createAdminClient>;
type Answer<T> = { data: T[] | null; error: unknown };

function rowsOf<T>({ data, error }: Answer<T>): T[] {
  if (error) throw error;
  return data ?? [];
}

const chunks = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) =>
    list.slice(i * CHUNK, (i + 1) * CHUNK),
  );

/** The person's points, and what each of their checks earned. Throws. */
export async function pointsOf(db: Db, userId: string) {
  type Check = Omit<CheckRow, "no_tree"> & { answer: string };
  type Report = {
    id: string;
    kind: "confirm" | "update" | "new";
    tree_id: string | null;
    dataset_species: string | null;
    ai_species: string | null;
    rarity: string | null;
    status: string;
    created_at: string;
  };
  const [checked, reported, unshaded, walked] = await Promise.all([
    db
      .from("tree_verifications")
      .select("id, tree_id, species, answer, rarity, created_at")
      .eq("user_id", userId)
      .limit(ROW_LIMIT)
      .returns<Check[]>(),
    db
      .from("tree_contributions")
      .select(
        "id, kind, tree_id, dataset_species, ai_species, rarity, status, created_at",
      )
      .eq("user_id", userId)
      .neq("status", "rejected")
      .limit(ROW_LIMIT)
      .returns<Report[]>(),
    db
      .from("tree_reports")
      .select("lat, lng, created_at")
      .eq("user_id", userId)
      .eq("kind", "no_shade")
      .not("lat", "is", null)
      .limit(ROW_LIMIT)
      .returns<NoShadeRow[]>(),
    db
      .from("walks")
      .select("distance_m")
      .eq("user_id", userId)
      .limit(ROW_LIMIT)
      .returns<WalkRow[]>(),
  ]);
  const reports = rowsOf<Report>(reported);
  const noShade = rowsOf<NoShadeRow>(unshaded);

  const checks: CheckRow[] = [
    ...rowsOf<Check>(checked).map(({ answer, species, ...row }) => ({
      ...row,
      species: answer === "same" ? species : null,
      no_tree: answer === "no_tree",
    })),
    ...reports
      .filter((row) => row.kind !== "new")
      .map((row) => ({
        id: row.id,
        tree_id: row.tree_id,
        species: row.kind === "confirm" ? row.dataset_species : row.ai_species,
        no_tree: false,
        rarity: row.rarity,
        created_at: row.created_at,
      })),
  ];
  const trees = [
    ...new Set(checks.flatMap((row) => (row.tree_id ? [row.tree_id] : []))),
  ];
  const waiting = reports.filter(
    (row) => row.kind === "new" && row.status !== "approved",
  );

  const [treeChecks, treeReports, twins, others] = await Promise.all([
    Promise.all(
      chunks(trees).map((ids) =>
        db
          .from("tree_verifications")
          .select("tree_id, user_id, answer, created_at")
          .in("tree_id", ids)
          .limit(ROW_LIMIT)
          .returns<
            {
              tree_id: string;
              user_id: string;
              answer: string;
              created_at: string;
            }[]
          >(),
      ),
    ),
    Promise.all(
      chunks(trees).map((ids) =>
        db
          .from("tree_contributions")
          .select("tree_id, user_id, created_at")
          .in("tree_id", ids)
          .neq("status", "rejected")
          .limit(ROW_LIMIT)
          .returns<
            { tree_id: string; user_id: string; created_at: string }[]
          >(),
      ),
    ),
    Promise.all(
      chunks(waiting).map((rows) =>
        db
          .from("tree_contributions")
          .select("duplicate_of")
          .in(
            "duplicate_of",
            rows.map((row) => row.id),
          )
          .neq("user_id", userId)
          .neq("status", "rejected")
          .limit(ROW_LIMIT)
          .returns<{ duplicate_of: string }[]>(),
      ),
    ),
    noShade.length
      ? db
          .from("tree_reports")
          .select("lat, lng, created_at")
          .eq("kind", "no_shade")
          .neq("user_id", userId)
          // A little wider than the reports themselves, for the ones beside.
          .gte("lat", Math.min(...noShade.map((row) => row.lat)) - 0.001)
          .lte("lat", Math.max(...noShade.map((row) => row.lat)) + 0.001)
          .gte("lng", Math.min(...noShade.map((row) => row.lng)) - 0.001)
          .lte("lng", Math.max(...noShade.map((row) => row.lng)) + 0.001)
          .limit(ROW_LIMIT)
          .returns<NoShadeRow[]>()
      : { data: [], error: null },
  ]);
  const seconded = new Set(
    twins.flatMap((answer) =>
      rowsOf<{ duplicate_of: string }>(answer).map((row) => row.duplicate_of),
    ),
  );

  return countPoints({
    checks,
    newTrees: reports
      .filter((row) => row.kind === "new")
      .map((row) => ({
        id: row.id,
        rarity: row.rarity,
        species: row.ai_species,
        confirmed: row.status === "approved" || seconded.has(row.id),
        created_at: row.created_at,
      })),
    history: [
      ...treeChecks.flatMap((answer) =>
        rowsOf<{
          tree_id: string;
          user_id: string;
          answer: string;
          created_at: string;
        }>(answer).map((row) => ({
          tree_id: row.tree_id,
          mine: row.user_id === userId,
          no_tree: row.answer === "no_tree",
          created_at: row.created_at,
        })),
      ),
      ...treeReports.flatMap((answer) =>
        rowsOf<{ tree_id: string; user_id: string; created_at: string }>(
          answer,
        ).map((row) => ({
          tree_id: row.tree_id,
          mine: row.user_id === userId,
          no_tree: false,
          created_at: row.created_at,
        })),
      ),
    ],
    noShade,
    othersNoShade: rowsOf<NoShadeRow>(others),
    walks: rowsOf<WalkRow>(walked),
  });
}
