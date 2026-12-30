import {
  type ClaimKind,
  checkParts,
  CONFIRMED_POINTS,
  MIN_WALK_M,
  NEAR_TREE_M,
  NEAR_TREE_SLACK_M,
  openBox,
  POINTS,
  RECHECK_DAYS,
  REMOTE_DAYS,
  REMOTE_M,
  SAME_TREE_DAYS,
  sumParts,
} from "@shared/points";
import { boxAround, metresBetween } from "@shared/schemas/contribution";
import type {
  Award,
  AwardBlock,
  AwardPart,
  PointLoss,
} from "@shared/schemas/points";
import type { SupabaseClient } from "@supabase/supabase-js";
import { startOfIsraelDay } from "./israelTime";

/*
 * Giving points (docs/13-points.markdown). The amounts and the sum are in
 * shared/points.ts; this finds out which apply, and writes them down in
 * point_events (20261228120000_point_events.sql).
 *
 * Points never stop anything from being saved: whatever goes wrong here is
 * logged, the award is null, and the screen thanks without a score.
 */

type Point = { lat: number; lng: number };
/** Where the phone was, and how sure it was of it, in metres. */
export type Fix = Point & { accuracy?: number | null };

/** The saved row the points are for. */
type Source =
  | { verification_id: string }
  | { contribution_id: string }
  | { report_id: string }
  | { walk_id: string };

const DAY_MS = 24 * 60 * 60 * 1000;
/** Two reports of a place this near each other are of the same thing. */
const SAME_PLACE_M: Record<ClaimKind, number> = {
  new_tree: 10,
  no_tree: 10,
  no_shade: 30,
};

/** The latest unconfirmed reports looked up for the history. */
const OPEN_CLAIMS = 10;

const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_MS).toISOString();

type Result<T> = { data: T | null; error: unknown };

/** The rows, or throws. */
function rows<T>({ data, error }: Result<T[]>): T[] {
  if (error) throw error;
  return data ?? [];
}

/** Somebody's points, or null when they cannot be read. */
export async function pointsTotal(
  db: SupabaseClient,
  userId: string,
): Promise<number | null> {
  try {
    const { data, error } = await db.rpc("points_total", { p_user: userId });
    if (error) throw error;
    return typeof data === "number" ? data : null;
  } catch (error) {
    console.error("reading points failed:", error);
    return null;
  }
}

async function safely(work: () => Promise<Award>): Promise<Award | null> {
  try {
    return await work();
  } catch (error) {
    console.error("giving points failed:", error);
    return null;
  }
}

/** Whether the phone was by the tree; null when it was. */
export function awayFrom(
  tree: Point,
  phone: Fix | null | undefined,
): AwardBlock | null {
  if (!phone) return "no_location";
  const slack = Math.min(phone.accuracy ?? 0, NEAR_TREE_SLACK_M);
  return metresBetween(tree, phone) <= NEAR_TREE_M + slack ? null : "too_far";
}

async function finish(
  db: SupabaseClient,
  userId: string,
  award: Omit<Award, "total">,
): Promise<Award> {
  const total = await pointsTotal(db, userId);
  if (total === null) throw new Error("no total");
  return { ...award, total };
}

function nothing(db: SupabaseClient, userId: string, blocked: AwardBlock) {
  return finish(db, userId, {
    points: 0,
    parts: [],
    rare: false,
    box: null,
    later: 0,
    blocked,
  });
}

async function write(
  db: SupabaseClient,
  event: {
    user_id: string;
    kind: string;
    points: number;
    parts: AwardPart[];
    rare?: boolean;
    tree_id?: string | null;
    lat?: number | null;
    lng?: number | null;
  } & Partial<Record<string, unknown>>,
) {
  const { error } = await db.from("point_events").insert(event);
  if (error) throw error;
}

/**
 * Writes down points that were taken off, for the person to see where they
 * went. Only the number, the reason and the day. The points are off already,
 * so when this fails it is only logged.
 */
export async function noteLoss(
  db: SupabaseClient,
  lost: { user_id: string; points: number }[],
  reason: PointLoss,
) {
  const sums = new Map<string, number>();
  for (const { user_id, points } of lost)
    sums.set(user_id, (sums.get(user_id) ?? 0) + points);
  const losses = [...sums]
    .filter(([, points]) => points > 0)
    .map(([user_id, points]) => ({ user_id, points, reason }));
  if (!losses.length) return;
  const { error } = await db.from("point_losses").insert(losses);
  if (error) console.error("noting lost points failed:", error);
}

/** Whether they had points for this tree in the last SAME_TREE_DAYS. */
async function hadPointsFor(
  db: SupabaseClient,
  userId: string,
  treeId: string,
) {
  const found = rows(
    await db
      .from("point_events")
      .select("id")
      .eq("user_id", userId)
      .eq("tree_id", treeId)
      .in("kind", ["check", "no_tree"])
      .gte("created_at", daysAgo(SAME_TREE_DAYS))
      .limit(1),
  );
  return found.length > 0;
}

/** A tree on the map was checked, or photographed and confirmed. */
export function awardCheck(
  db: SupabaseClient,
  check: {
    userId: string;
    source: Source;
    treeId: string;
    tree: Point;
    phone: Fix | null;
    species: string | null;
    rare: boolean;
  },
): Promise<Award | null> {
  const { userId, source, treeId, tree, species, rare } = check;
  return safely(async () => {
    const away = awayFrom(tree, check.phone);
    if (away) return nothing(db, userId, away);
    if (await hadPointsFor(db, userId, treeId))
      return nothing(db, userId, "again");

    // The row just saved is among these: left out by its id.
    const self =
      "verification_id" in source
        ? source.verification_id
        : "contribution_id" in source
          ? source.contribution_id
          : "";
    const checks = () =>
      db
        .from("tree_verifications")
        .select("id, created_at")
        .neq("id", self)
        .neq("answer", "no_tree");
    const photographed = () =>
      db
        .from("tree_contributions")
        .select("id, created_at")
        .neq("id", self)
        .neq("status", "rejected");
    type Row = { id: string; created_at: string };
    const newest = { ascending: false };

    const [west, south, east, north] = boxAround(tree, REMOTE_M);
    const yearAgo = daysAgo(REMOTE_DAYS);
    const [
      treeChecks,
      treePhotos,
      speciesChecks,
      speciesPhotos,
      areaChecks,
      areaPhotos,
      today,
    ] = await Promise.all([
      checks()
        .eq("tree_id", treeId)
        .order("created_at", newest)
        .limit(1)
        .returns<Row[]>(),
      photographed()
        .eq("tree_id", treeId)
        .order("created_at", newest)
        .limit(1)
        .returns<Row[]>(),
      checks()
        .eq("user_id", userId)
        .eq("species", species ?? "")
        .limit(1)
        .returns<Row[]>(),
      photographed()
        .eq("user_id", userId)
        .eq("dataset_species", species ?? "")
        .limit(1)
        .returns<Row[]>(),
      checks()
        .gte("created_at", yearAgo)
        .gte("lat", south)
        .lte("lat", north)
        .gte("lng", west)
        .lte("lng", east)
        .limit(1)
        .returns<Row[]>(),
      photographed()
        .gte("created_at", yearAgo)
        .gte("lat", south)
        .lte("lat", north)
        .gte("lng", west)
        .lte("lng", east)
        .limit(1)
        .returns<Row[]>(),
      db
        .from("point_events")
        .select("id")
        .eq("user_id", userId)
        .eq("kind", "check")
        .gte("created_at", startOfIsraelDay(Date.now()).toISOString())
        .limit(1)
        .returns<{ id: string }[]>(),
    ]);

    const last = [...rows(treeChecks), ...rows(treePhotos)]
      .map((row) => row.created_at)
      .sort()
      .at(-1);
    const nobodyNear = !rows(areaChecks).length && !rows(areaPhotos).length;
    const parts = checkParts({
      first: !last,
      recent: Boolean(last && last >= daysAgo(RECHECK_DAYS)),
      newSpecies: Boolean(
        species && !rows(speciesChecks).length && !rows(speciesPhotos).length,
      ),
      remote: last ? last < yearAgo : nobodyNear,
      daily: !rows(today).length,
    });
    const box = openBox();
    const points = sumParts(parts, rare, box ?? 0);

    await write(db, {
      user_id: userId,
      kind: "check",
      points,
      parts,
      rare,
      tree_id: treeId,
      lat: tree.lat,
      lng: tree.lng,
      ...source,
    });
    await undoNoTree(db, userId, treeId);
    return finish(db, userId, {
      points,
      parts,
      rare,
      box,
      later: 0,
      blocked: null,
    });
  });
}

type ClaimRow = {
  id: string;
  user_id: string;
  rare: boolean;
  tree_id: string | null;
  lat: number | null;
  lng: number | null;
  verification_id: string | null;
  contribution_id: string | null;
  report_id: string | null;
};
const CLAIM_COLUMNS =
  "id, user_id, rare, tree_id, lat, lng, verification_id, contribution_id, report_id";

/** Reports of the same thing in the same place, first one first. */
async function claimsLike(
  db: SupabaseClient,
  kind: ClaimKind,
  at: { treeId: string | null; point: Point | null },
): Promise<ClaimRow[]> {
  const query = db
    .from("point_events")
    .select(CLAIM_COLUMNS)
    .eq("kind", kind)
    .order("created_at", { ascending: true })
    .limit(50);
  if (at.treeId)
    return rows(await query.eq("tree_id", at.treeId).returns<ClaimRow[]>());
  if (!at.point) return [];
  const radius = SAME_PLACE_M[kind];
  const [west, south, east, north] = boxAround(at.point, radius);
  const found = rows(
    await query
      .gte("lat", south)
      .lte("lat", north)
      .gte("lng", west)
      .lte("lng", east)
      .returns<ClaimRow[]>(),
  );
  return found.filter(
    (row) =>
      row.lat !== null &&
      row.lng !== null &&
      metresBetween({ lat: row.lat, lng: row.lng }, at.point!) <= radius,
  );
}

/** The rest of a report's points: somebody else confirmed it. Once. */
async function confirmClaim(
  db: SupabaseClient,
  kind: ClaimKind,
  claim: ClaimRow,
) {
  const { error } = await db.from("point_events").upsert(
    {
      user_id: claim.user_id,
      kind: "confirmed",
      points: CONFIRMED_POINTS[kind] * (claim.rare ? 2 : 1),
      rare: claim.rare,
      tree_id: claim.tree_id,
      lat: claim.lat,
      lng: claim.lng,
      verification_id: claim.verification_id,
      contribution_id: claim.contribution_id,
      report_id: claim.report_id,
    },
    {
      onConflict:
        "user_id,kind,verification_id,contribution_id,report_id,walk_id",
      ignoreDuplicates: true,
    },
  );
  if (error) throw error;
}

/**
 * Something the map has wrong: a new tree, a tree that is not there, no
 * shade. A little now, and the rest once somebody else reports the same
 * (or, for a photographed new tree, a reviewer approves it). Reporting what
 * somebody already did gives the first one the rest.
 */
export function awardClaim(
  db: SupabaseClient,
  claim: {
    userId: string;
    source: Source;
    kind: ClaimKind;
    treeId: string | null;
    /** The tree, or the place. */
    at: Point | null;
    /** Where the phone was, for a tree on the map. */
    phone: Fix | null;
  },
): Promise<Award | null> {
  const { userId, source, kind, treeId, at } = claim;
  return safely(async () => {
    if (!at) return nothing(db, userId, "no_location");
    const away = awayFrom(at, claim.phone);
    if (away) return nothing(db, userId, away);
    if (treeId && (await hadPointsFor(db, userId, treeId)))
      return nothing(db, userId, "again");

    const earlier = await claimsLike(db, kind, { treeId, point: at });
    if (earlier.some((row) => row.user_id === userId))
      return nothing(db, userId, "again");
    const first = earlier[0];
    if (first) await confirmClaim(db, kind, first);

    const parts: AwardPart[] = [{ key: kind, points: POINTS[kind] }];
    const points = sumParts(parts, false);
    await write(db, {
      user_id: userId,
      kind,
      points,
      parts,
      tree_id: treeId,
      lat: at.lat,
      lng: at.lng,
      ...source,
    });
    return finish(db, userId, {
      points,
      parts,
      rare: false,
      box: null,
      later: first ? 0 : CONFIRMED_POINTS[kind],
      blocked: null,
    });
  });
}

/**
 * Somebody photographed a tree that others said is not there: they were
 * wrong, and their points go, unless a second person had confirmed it.
 */
async function undoNoTree(db: SupabaseClient, userId: string, treeId: string) {
  const claims = await claimsLike(db, "no_tree", { treeId, point: null });
  // Two people saw no tree: one photo does not settle that.
  if (new Set(claims.map((row) => row.user_id)).size !== 1) return;
  const wrong = claims
    .filter((row) => row.user_id !== userId)
    .map((row) => row.id);
  if (!wrong.length) return;
  const lost = rows(
    await db
      .from("point_events")
      .delete()
      .in("id", wrong)
      .select("user_id, points")
      .returns<{ user_id: string; points: number }[]>(),
  );
  await noteLoss(db, lost, "tree_found");
}

/** A finished walk. Two walks at the same time count once. */
export function awardWalk(
  db: SupabaseClient,
  walk: {
    userId: string;
    walkId: string;
    distanceM: number;
    startedAt: string;
  },
): Promise<Award | null> {
  const { userId } = walk;
  return safely(async () => {
    const parts: AwardPart[] = [];
    if (walk.distanceM >= MIN_WALK_M) {
      const since = rows(
        await db
          .from("point_events")
          .select("id")
          .eq("user_id", userId)
          .eq("kind", "walk")
          .gte("created_at", walk.startedAt)
          .limit(1),
      );
      if (!since.length) {
        parts.push({ key: "walk", points: POINTS.walk });
        await write(db, {
          user_id: userId,
          kind: "walk",
          points: POINTS.walk,
          parts,
          walk_id: walk.walkId,
        });
      }
    }
    return finish(db, userId, {
      points: sumParts(parts, false),
      parts,
      rare: false,
      box: null,
      later: 0,
      blocked: null,
    });
  });
}

/**
 * A reviewer decided on a photographed tree: an approved new tree earns the
 * rest of its points, and a rejected report loses what it earned.
 */
export async function settleContribution(
  db: SupabaseClient,
  id: string,
  status: "approved" | "rejected",
) {
  try {
    if (status === "rejected") {
      const lost = rows(
        await db
          .from("point_events")
          .delete()
          .eq("contribution_id", id)
          .select("user_id, points")
          .returns<{ user_id: string; points: number }[]>(),
      );
      await noteLoss(db, lost, "not_approved");
      return;
    }
    const [claim] = rows(
      await db
        .from("point_events")
        .select(CLAIM_COLUMNS)
        .eq("contribution_id", id)
        .eq("kind", "new_tree")
        .limit(1)
        .returns<ClaimRow[]>(),
    );
    if (claim) await confirmClaim(db, "new_tree", claim);
  } catch (error) {
    console.error("settling points failed:", error);
  }
}

/**
 * Of somebody's reports that nobody confirmed yet, the ones that would still
 * earn the rest of their points: the first of their kind at that place, or a
 * photographed new tree still waiting for a reviewer (`waiting`, by
 * contribution id).
 */
export async function openClaims(
  db: SupabaseClient,
  userId: string,
  waiting: Set<string>,
): Promise<Set<string>> {
  type Row = ClaimRow & { kind: ClaimKind | "confirmed" };
  const mine = rows(
    await db
      .from("point_events")
      .select(`${CLAIM_COLUMNS}, kind`)
      .eq("user_id", userId)
      .in("kind", [...Object.keys(CONFIRMED_POINTS), "confirmed"])
      .order("created_at", { ascending: false })
      .limit(OPEN_CLAIMS * 4)
      .returns<Row[]>(),
  );
  const source = (row: ClaimRow) =>
    row.verification_id ?? row.contribution_id ?? row.report_id;
  const confirmed = new Set(
    mine.filter((row) => row.kind === "confirmed").map(source),
  );
  const unsettled = mine
    .filter((row) => row.kind !== "confirmed" && !confirmed.has(source(row)))
    .slice(0, OPEN_CLAIMS);
  const open = await Promise.all(
    unsettled.map(async (row) => {
      if (row.contribution_id && waiting.has(row.contribution_id)) return true;
      const [first] = await claimsLike(db, row.kind as ClaimKind, {
        treeId: row.tree_id,
        point:
          row.lat === null || row.lng === null
            ? null
            : { lat: row.lat, lng: row.lng },
      });
      return first?.id === row.id;
    }),
  );
  return new Set(unsettled.filter((_, i) => open[i]).map((row) => row.id));
}
