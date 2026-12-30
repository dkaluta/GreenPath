import { rarityFrom, type Rarity } from "@shared/rarity";
import { pointsFor } from "@shared/points";
import { type Collection, photoPathSchema } from "@shared/schemas/verification";
import type { PointsHistory } from "@shared/schemas/points";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { IMAGE_BUCKET, IMAGE_URL_TTL_SECONDS } from "../lib/storage";
import { noteLoss, openClaims, pointsTotal } from "../lib/points";
import {
  buildHistory,
  type CheckRow,
  type EventRow,
  HISTORY_LIMIT,
  type LossRow,
  type PhotographedRow,
} from "../lib/pointsHistory";
import { createAdminClient } from "../lib/supabase";

/*
 * The personal tree collection (screen 9): every species the person has
 * confirmed with "same" or photographed with "report a tree", and how many
 * streets they helped with.
 *
 * Reported trees (tree_contributions) count while they wait for review and
 * once approved, never once rejected. A confirmed יע"ד tree counts under the
 * dataset's species; an updated or new one under the species image
 * recognition found, once it has (the person's own words are free text and
 * are left for the reviewer).
 *
 * Only the caller's own rows are read. Nothing about the person beyond
 * these counts is returned.
 */

type VerificationRow = {
  tree_id?: string | null;
  species: string | null;
  street: string | null;
  answer: string;
  tree_photo_path: string | null;
  created_at: string;
  /** Saved from the tree tiles (lib/tiles/rarity.ts); missing on old rows. */
  rarity?: string | null;
};

type ContributionRow = {
  tree_id?: string | null;
  kind: "confirm" | "update" | "new";
  dataset_species: string | null;
  ai_species: string | null;
  photo_path: string;
  created_at: string;
  rarity?: string | null;
};

/** Plenty for one person; keeps a runaway account from costing a lot. */
const ROW_LIMIT = 5000;
/** The most rows the API gives at once. */
const EVENT_LIMIT = 1000;

/** The latest confirmations kept per species, for its page in the guide. */
const VERIFICATIONS_PER_SPECIES = 50;

/** Pure, so it can be tested without a database. */
export function buildCollection(
  checked: VerificationRow[],
  reportStreets: (string | null)[],
  contributions: ContributionRow[] = [],
): Omit<Collection, "species"> & {
  species: (Omit<Collection["species"][number], "photo_url"> & {
    photo_path: string | null;
  })[];
} {
  const bySpecies = new Map<
    string,
    {
      count: number;
      first: string;
      /** When the photo shown was taken: the latest check that has one. */
      photo_at: string;
      photo_path: string | null;
      verifications: {
        at: string;
        street: string | null;
        rarity: Rarity | null;
      }[];
    }
  >();

  // A reported tree reads like a check: "same" when we know its species.
  const verifications: VerificationRow[] = [
    ...checked,
    ...contributions.map((row) => {
      const species =
        row.kind === "confirm" ? row.dataset_species : row.ai_species;
      return {
        tree_id: row.tree_id,
        species,
        street: null,
        answer: species ? "same" : "reported",
        tree_photo_path: row.photo_path,
        created_at: row.created_at,
        rarity: row.rarity,
      };
    }),
  ];

  for (const row of verifications) {
    if (row.answer !== "same" || !row.species) continue;
    const check = {
      at: row.created_at,
      street: row.street,
      rarity: rarityFrom(row.rarity),
    };
    const entry = bySpecies.get(row.species);
    if (!entry) {
      bySpecies.set(row.species, {
        count: 1,
        first: row.created_at,
        photo_at: row.tree_photo_path ? row.created_at : "",
        photo_path: row.tree_photo_path,
        verifications: [check],
      });
      continue;
    }
    entry.count += 1;
    entry.verifications.push(check);
    if (row.created_at < entry.first) entry.first = row.created_at;
    if (row.tree_photo_path && row.created_at > entry.photo_at) {
      entry.photo_at = row.created_at;
      entry.photo_path = row.tree_photo_path;
    }
  }

  const streets = new Set(
    [...verifications.map((row) => row.street), ...reportStreets]
      .filter((street): street is string => Boolean(street))
      .map((street) => street.trim().toLocaleLowerCase()),
  );

  // Each tree once, however many times it was checked, at its best.
  const worth = new Map<string, number>();
  verifications.forEach((row, i) => {
    const key = row.tree_id ?? `row:${i}`;
    worth.set(
      key,
      Math.max(worth.get(key) ?? 0, pointsFor(rarityFrom(row.rarity))),
    );
  });

  return {
    species: [...bySpecies.entries()]
      .map(([species, entry]) => ({
        species,
        count: entry.count,
        first_collected_at: entry.first,
        photo_path: entry.photo_path,
        verifications: entry.verifications
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, VERIFICATIONS_PER_SPECIES),
      }))
      .sort((a, b) => b.first_collected_at.localeCompare(a.first_collected_at)),
    streets_helped: streets.size,
    trees_verified: verifications.filter((row) => row.answer !== "no_tree")
      .length,
    trees_discovered: contributions.filter((row) => row.kind === "new").length,
    points: [...worth.values()].reduce((sum, n) => sum + n, 0),
    rare_trees: [
      ...new Set(
        verifications.flatMap((row) =>
          row.tree_id && row.answer !== "no_tree" && rarityFrom(row.rarity)
            ? [row.tree_id]
            : [],
        ),
      ),
    ],
  };
}

/** The points earned with a photo: with its check, or its reports. */
async function pointsWith(
  db: SupabaseClient,
  userId: string,
  path: string,
  reports: string[],
): Promise<{ user_id: string; points: number }[]> {
  const checks = await db
    .from("tree_verifications")
    .select("id")
    .eq("user_id", userId)
    .or(`tree_photo_path.eq.${path},leaves_photo_path.eq.${path}`)
    .returns<{ id: string }[]>();
  const events = (column: string, ids: string[]) =>
    ids.length
      ? db
          .from("point_events")
          .select("user_id, points")
          .eq("user_id", userId)
          .in(column, ids)
          .returns<{ user_id: string; points: number }[]>()
      : { data: [], error: null };
  const found = await Promise.all([
    events(
      "verification_id",
      (checks.data ?? []).map((row) => row.id),
    ),
    events("contribution_id", reports),
  ]);
  const error = checks.error ?? found[0].error ?? found[1].error;
  if (error) console.error("reading a photo's points failed:", error);
  return found.flatMap((result) => result.data ?? []);
}

export const collection = new Hono<AppEnv>()

  // GET /api/collection
  .get("/", async (c) => {
    const supabase = createAdminClient(c.env);
    const userId = c.get("user").id;

    const [verifications, reports, contributions, points] = await Promise.all([
      supabase
        .from("tree_verifications")
        .select(
          "tree_id, species, street, answer, tree_photo_path, created_at, rarity",
        )
        .eq("user_id", userId)
        .limit(ROW_LIMIT)
        .returns<VerificationRow[]>(),
      supabase
        .from("tree_reports")
        .select("street")
        .eq("user_id", userId)
        .not("street", "is", null)
        .limit(ROW_LIMIT)
        .returns<{ street: string | null }[]>(),
      supabase
        .from("tree_contributions")
        .select(
          "kind, tree_id, dataset_species, ai_species, photo_path, created_at, rarity",
        )
        .eq("user_id", userId)
        .neq("status", "rejected")
        .limit(ROW_LIMIT)
        .returns<ContributionRow[]>(),
      pointsTotal(supabase, userId),
    ]);

    if (verifications.error || reports.error || contributions.error) {
      console.error(
        "load collection failed:",
        verifications.error ?? reports.error ?? contributions.error,
      );
      return fail(c, 500, "database_error", "Could not load your collection.");
    }

    const built = buildCollection(
      verifications.data,
      reports.data.map((row) => row.street),
      contributions.data,
    );

    // Signed links for the photos, all in one request.
    const paths = built.species
      .map((entry) => entry.photo_path)
      .filter((path) => path !== null);
    const signed = paths.length
      ? await supabase.storage
          .from(IMAGE_BUCKET)
          .createSignedUrls(paths, IMAGE_URL_TTL_SECONDS)
      : null;

    const result: Collection = {
      ...built,
      // Without the points table, what the trees alone are worth.
      points: points ?? built.points,
      species: built.species.map(({ photo_path, ...entry }) => ({
        ...entry,
        photo_path,
        photo_url:
          signed?.data?.find((item) => item.path === photo_path)?.signedUrl ??
          null,
      })),
    };
    return c.json(result);
  })

  /*
   * GET /api/collection/points - where the person's points came from: each
   * check, report and walk with what it earned and its photo, and the
   * points taken off, the latest first.
   */
  .get("/points", async (c) => {
    const db = createAdminClient(c.env);
    const userId = c.get("user").id;
    const newest = { ascending: false };

    const [total, events, checks, photographed, losses] = await Promise.all([
      pointsTotal(db, userId),
      db
        .from("point_events")
        .select(
          "id, kind, points, parts, rare, created_at, verification_id, contribution_id, report_id, walk_id",
        )
        .eq("user_id", userId)
        .order("created_at", newest)
        .limit(EVENT_LIMIT)
        .returns<EventRow[]>(),
      db
        .from("tree_verifications")
        .select("id, species, street, answer, tree_photo_path, created_at")
        .eq("user_id", userId)
        .order("created_at", newest)
        .limit(EVENT_LIMIT)
        .returns<CheckRow[]>(),
      db
        .from("tree_contributions")
        .select(
          "id, kind, status, dataset_species, ai_species, photo_path, created_at",
        )
        .eq("user_id", userId)
        .order("created_at", newest)
        .limit(EVENT_LIMIT)
        .returns<PhotographedRow[]>(),
      db
        .from("point_losses")
        .select("id, points, reason, created_at")
        .eq("user_id", userId)
        .order("created_at", newest)
        .limit(HISTORY_LIMIT)
        .returns<LossRow[]>(),
    ]);
    const error = events.error ?? checks.error ?? photographed.error;
    if (total === null || error) {
      console.error("load points history failed:", error);
      return fail(c, 500, "database_error", "Could not load your points.");
    }
    // The table may not be there yet: the rest still says where they are from.
    if (losses.error) console.error("load lost points failed:", losses.error);

    const waiting = new Set(
      (photographed.data ?? [])
        .filter((row) => row.status === "pending")
        .map((row) => row.id),
    );
    const open = await openClaims(db, userId, waiting).catch((e: unknown) => {
      console.error("load open reports failed:", e);
      return new Set<string>();
    });

    const entries = buildHistory({
      events: events.data ?? [],
      checks: checks.data ?? [],
      photographed: photographed.data ?? [],
      losses: losses.data ?? [],
      open,
    });
    const paths = entries.flatMap((entry) => entry.photo_path ?? []);
    const signed = paths.length
      ? await db.storage
          .from(IMAGE_BUCKET)
          .createSignedUrls(paths, IMAGE_URL_TTL_SECONDS)
      : null;
    const urls = new Map(
      signed?.data?.map((item) => [item.path, item.signedUrl]) ?? [],
    );
    c.header("Cache-Control", "no-store");
    return c.json({
      total,
      entries: entries.map((entry) => ({
        ...entry,
        photo_url: urls.get(entry.photo_path) || null,
      })),
    } satisfies PointsHistory);
  })

  /*
   * DELETE /api/collection/photos { path } - deletes one of the person's
   * own photos after it was sent, and the check or report it was sent
   * with: neither means anything without the photo, and a report's photo
   * may be shared on (routes/photos.ts) only while the report is there.
   * The person's garden follows, since it is counted from these rows, and
   * so do its points (point_events, on delete cascade).
   */
  .delete(
    "/photos",
    validate("json", z.object({ path: photoPathSchema })),
    async (c) => {
      const { path } = c.req.valid("json");
      // Whose it is follows from the rows below, not from its path: photos
      // from a temporary account keep that account's folder after it is
      // merged into this one (lib/mergeAccounts.ts).
      const userId = c.get("user").id;

      const db = createAdminClient(c.env);
      // A report's other photos (another angle, from anyone) go with it:
      // found first, since the rows go with the report (on delete cascade).
      const reportIds = await db
        .from("tree_contributions")
        .select("id")
        .eq("user_id", userId)
        .eq("photo_path", path)
        .returns<{ id: string }[]>();
      if (reportIds.error) {
        console.error("delete photo lookup failed:", reportIds.error);
        return fail(c, 500, "database_error", "Could not delete the photo.");
      }
      const ids = (reportIds.data ?? []).map((row) => row.id);
      const extras = ids.length
        ? await db
            .from("tree_contribution_photos")
            .select("photo_path")
            .in("contribution_id", ids)
            .returns<{ photo_path: string }[]>()
        : { data: [], error: null };
      if (extras.error) {
        console.error("delete photo lookup failed:", extras.error);
        return fail(c, 500, "database_error", "Could not delete the photo.");
      }

      // What it earned, read before it goes with the rows (on delete
      // cascade), to say afterwards where the points went.
      const worth = await pointsWith(db, userId, path, ids);

      const [checks, reports, angles] = await Promise.all([
        db
          .from("tree_verifications")
          .delete()
          .eq("user_id", userId)
          .or(`tree_photo_path.eq.${path},leaves_photo_path.eq.${path}`)
          .select("tree_photo_path, leaves_photo_path")
          .returns<
            {
              tree_photo_path: string | null;
              leaves_photo_path: string | null;
            }[]
          >(),
        db
          .from("tree_contributions")
          .delete()
          .eq("user_id", userId)
          .eq("photo_path", path)
          .select("photo_path")
          .returns<{ photo_path: string }[]>(),
        // Another angle the person added to someone's report.
        db
          .from("tree_contribution_photos")
          .delete()
          .eq("user_id", userId)
          .eq("photo_path", path)
          .select("photo_path")
          .returns<{ photo_path: string }[]>(),
      ]);
      if (checks.error || reports.error || angles.error) {
        console.error(
          "delete photo failed:",
          checks.error ?? reports.error ?? angles.error,
        );
        return fail(c, 500, "database_error", "Could not delete the photo.");
      }
      if (!checks.data.length && !reports.data.length && !angles.data.length) {
        return fail(c, 404, "not_found", "There is no such photo.");
      }

      await noteLoss(db, worth, "photo_deleted");

      // The photo, a leaves photo sent with the same check, and the other
      // angles of a deleted report.
      const paths = new Set<string>([path]);
      for (const row of checks.data) {
        if (row.leaves_photo_path) paths.add(row.leaves_photo_path);
      }
      if (reports.data.length)
        for (const row of extras.data ?? []) paths.add(row.photo_path);
      // Where each photo was taken goes with it.
      const tags = await db
        .from("tree_photos")
        .delete()
        .in("photo_path", [...paths]);
      if (tags.error) console.error("delete geotag failed:", tags.error);
      const { error } = await db.storage.from(IMAGE_BUCKET).remove([...paths]);
      // The rows are gone, so nothing links to the file any more; a file
      // left behind is only tidied, not shown.
      if (error) console.error("delete photo file failed:", error);
      return c.body(null, 204);
    },
  );
