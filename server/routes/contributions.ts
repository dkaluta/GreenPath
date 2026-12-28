import type { Rarity } from "@shared/rarity";
import { TREE_CODE_PATTERN, treeCode } from "@shared/treeCode";
import {
  addContributionPhotoSchema,
  boxAround,
  createContributionSchema,
  DUPLICATE_RADIUS_M,
  MATCH_RADIUS_M,
  MAX_EXTRA_PHOTOS,
  MAX_EXTRA_PHOTOS_EACH,
  MAX_PHOTO_AGE_MIN,
  metresBetween,
  type AddedPhoto,
  type ContributionKind,
  type NearbyContribution,
} from "@shared/schemas/contribution";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { ownsPhotos } from "../lib/photos";
import { cityIdAt } from "../lib/routing/cities";
import { awardCheck, awardClaim } from "../lib/points";
import { createAdminClient } from "../lib/supabase";
import { rarityOf } from "../lib/tiles/rarity";
import { recognizeContribution, recognizerFor } from "../lib/treeRecognition";
import { findTrees } from "./trees";

/*
 * Trees people photograph and report from the map. The photo is taken with
 * the app's camera and uploaded first through POST /api/uploads; this route
 * checks its geotag and the rest, and stores it as pending verification. It
 * never writes to the trees themselves. Image recognition, when one is
 * configured, runs after the response (lib/treeRecognition.ts).
 *
 * Duplicates: a person cannot send the same tree twice while it waits for
 * review, and a new tree a few metres from one someone else already
 * reported is linked to that one (duplicate_of), so a reviewer sees them
 * together and only one becomes a tree.
 *
 * More angles: anyone signed in can add a photo to a report near them
 * (GET /near lists them, POST /:id/photos adds one), up to
 * MAX_EXTRA_PHOTOS a report and MAX_EXTRA_PHOTOS_EACH a person, and
 * recognition runs again on all of them together.
 */

const COLUMNS =
  "id, kind, tree_id, tree_code, lat, lng, species, condition, comment, status, ai_status, duplicate_of, created_at";

/** Phone clocks drift: a photo this far in the future still counts. */
const CLOCK_SKEW_MS = 2 * 60_000;

const ALREADY_REPORTED =
  "You already reported this tree. It is waiting for review.";

const BAD_PHOTO_AGE = "The photo was taken too long ago. Please take it again.";

/** Whether a photo was taken in the last MAX_PHOTO_AGE_MIN minutes. */
function isFresh(capturedAt: string) {
  const age = Date.now() - Date.parse(capturedAt);
  return age <= MAX_PHOTO_AGE_MIN * 60_000 && age >= -CLOCK_SKEW_MS;
}

type NearRow = {
  id: string;
  kind: ContributionKind;
  tree_id: string | null;
  lat: number;
  lng: number;
  species: string | null;
  ai_species: string | null;
  ai_confidence: number | null;
  user_id: string;
  duplicate_of: string | null;
  created_at: string;
};

/**
 * The reports within MATCH_RADIUS_M of a point, nearest first, one per
 * tree: the first report of a dataset tree, and new trees not linked to an
 * earlier one. Exported for tests.
 */
export function nearbyReports(
  rows: NearRow[],
  extras: { contribution_id: string; user_id: string }[],
  point: { lat: number; lng: number },
  userId: string,
): NearbyContribution[] {
  const seenTrees = new Set<string>();
  const oldestFirst = [...rows].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  const kept = oldestFirst.filter((row) => {
    if (row.duplicate_of) return false;
    if (metresBetween(row, point) > MATCH_RADIUS_M) return false;
    if (!row.tree_id) return true;
    if (seenTrees.has(row.tree_id)) return false;
    seenTrees.add(row.tree_id);
    return true;
  });
  return kept
    .map((row) => {
      const added = extras.filter((e) => e.contribution_id === row.id);
      const mine = added.filter((e) => e.user_id === userId).length;
      return {
        id: row.id,
        kind: row.kind,
        tree_id: row.tree_id,
        lat: row.lat,
        lng: row.lng,
        species: row.species ?? row.ai_species,
        photos: 1 + added.length,
        confidence: row.ai_confidence,
        can_add:
          added.length < MAX_EXTRA_PHOTOS && mine < MAX_EXTRA_PHOTOS_EACH,
        distance: metresBetween(row, point),
      };
    })
    .sort((a, b) => a.distance - b.distance)
    .map((report) => {
      const { distance, ...rest } = report;
      void distance;
      return rest;
    });
}

export const contributions = new Hono<AppEnv>()

  // GET /api/contributions/near?lat=&lng= - reports someone could add
  // another angle to, within MATCH_RADIUS_M. Nothing about who sent them.
  .get(
    "/near",
    validate(
      "query",
      z.object({
        lat: z.coerce.number().min(-90).max(90),
        lng: z.coerce.number().min(-180).max(180),
      }),
    ),
    async (c) => {
      const point = c.req.valid("query");
      const userId = c.get("user").id;
      const db = createAdminClient(c.env);
      const [minLng, minLat, maxLng, maxLat] = boxAround(point, MATCH_RADIUS_M);
      const { data, error } = await db
        .from("tree_contributions")
        .select(
          "id, kind, tree_id, lat, lng, species, ai_species, ai_confidence, user_id, duplicate_of, created_at",
        )
        .neq("status", "rejected")
        .gte("lat", minLat)
        .lte("lat", maxLat)
        .gte("lng", minLng)
        .lte("lng", maxLng)
        .order("created_at", { ascending: true })
        .limit(50)
        .returns<NearRow[]>();
      if (error) return databaseError(c, error);
      const rows = data ?? [];
      const extras = rows.length
        ? await db
            .from("tree_contribution_photos")
            .select("contribution_id, user_id")
            .in(
              "contribution_id",
              rows.map((row) => row.id),
            )
            .returns<{ contribution_id: string; user_id: string }[]>()
        : { data: [], error: null };
      if (extras.error) return databaseError(c, extras.error);
      c.header("Cache-Control", "private, no-store");
      return c.json({
        contributions: nearbyReports(rows, extras.data ?? [], point, userId),
      });
    },
  )

  // POST /api/contributions/:id/photos - another angle of a reported tree.
  // Responds 201; recognition runs again on all its photos.
  .post(
    "/:id/photos",
    validate("param", z.object({ id: z.uuid() })),
    validate("json", addContributionPhotoSchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const input = c.req.valid("json");
      const userId = c.get("user").id;

      if (!ownsPhotos(c, input.photo_path)) {
        return fail(c, 403, "forbidden", "That photo was not uploaded by you.");
      }
      if (!isFresh(input.captured_at)) {
        return fail(c, 400, "stale_photo", BAD_PHOTO_AGE);
      }

      const db = createAdminClient(c.env);
      const { data: report, error } = await db
        .from("tree_contributions")
        .select("id, lat, lng, status")
        .eq("id", id)
        .maybeSingle<{
          id: string;
          lat: number;
          lng: number;
          status: string;
        }>();
      if (error) return databaseError(c, error);
      if (!report || report.status === "rejected") {
        return fail(c, 404, "not_found", "There is no such report.");
      }
      // Taken by the tree, like the report's own photo.
      if (metresBetween(report, input.photo_location) > MATCH_RADIUS_M) {
        return fail(
          c,
          400,
          "too_far",
          "The photo has to be taken near the tree.",
        );
      }

      const { data: added, error: addedError } = await db
        .from("tree_contribution_photos")
        .select("user_id")
        .eq("contribution_id", id)
        .returns<{ user_id: string }[]>();
      if (addedError) return databaseError(c, addedError);
      const extras = added ?? [];
      if (extras.length >= MAX_EXTRA_PHOTOS) {
        return fail(
          c,
          409,
          "enough_photos",
          "This tree has enough photos already. Thank you!",
        );
      }
      if (
        extras.filter((row) => row.user_id === userId).length >=
        MAX_EXTRA_PHOTOS_EACH
      ) {
        return fail(
          c,
          409,
          "already_added",
          "You already added photos of this tree.",
        );
      }

      const { data: row, error: insertError } = await db
        .from("tree_contribution_photos")
        .insert({
          contribution_id: id,
          // From the verified token, never from the body.
          user_id: userId,
          photo_path: input.photo_path,
          photo_lat: input.photo_location.lat,
          photo_lng: input.photo_location.lng,
          photo_accuracy_m: input.photo_accuracy_m,
          captured_at: input.captured_at,
          photo_licence: input.photo_licence ?? null,
        })
        .select("id")
        .single<{ id: string }>();
      if (insertError) return databaseError(c, insertError);

      // Look again, with every photo of it.
      const recognizer = recognizerFor(c.env);
      if (recognizer) {
        await db
          .from("tree_contributions")
          .update({ ai_status: "queued" })
          .eq("id", id);
        const job = recognizeContribution(c.env, id, recognizer);
        try {
          c.executionCtx.waitUntil(job);
        } catch {
          // No execution context (tests, Node): it just runs.
        }
      }
      const body: AddedPhoto = {
        id: row.id,
        contribution_id: id,
        photos: extras.length + 2,
        ai_status: recognizer ? "queued" : "skipped",
      };
      return c.json(body, 201);
    },
  )

  // POST /api/contributions - send one. Responds 201, status "pending".
  .post("/", validate("json", createContributionSchema), async (c) => {
    const input = c.req.valid("json");
    const userId = c.get("user").id;

    if (!ownsPhotos(c, input.photo_path)) {
      return fail(c, 403, "forbidden", "That photo was not uploaded by you.");
    }

    // Taken just now, there: not an old photo from the gallery.
    if (!isFresh(input.captured_at)) {
      return fail(c, 400, "stale_photo", BAD_PHOTO_AGE);
    }

    const db = createAdminClient(c.env);
    const recognizer = recognizerFor(c.env);
    let duplicateOf: string | null = null;
    let datasetSpecies: string | null = null;
    let rarity: Rarity | null = null;
    let treeAt: { lat: number; lng: number } | null = null;

    if (input.tree_id) {
      // The tree has to be a real יע"ד tree near where the pin is.
      const near = await findTrees(
        c.env,
        boxAround(input.location, MATCH_RADIUS_M),
      );
      const tree = near.trees.find((t) => t.id === input.tree_id);
      if (!tree || metresBetween(tree, input.location) > MATCH_RADIUS_M) {
        return fail(
          c,
          400,
          "unknown_tree",
          "That tree is not near the pin. Choose a tree close to it.",
        );
      }
      treeAt = { lat: tree.lat, lng: tree.lng };
      datasetSpecies = tree.species_en ?? tree.genus ?? null;
      // A rare tree keeps its mark, for the badge in the collection.
      rarity = await rarityOf(c.env.TREE_TILES, tree.id, tree);

      const { data, error } = await db
        .from("tree_contributions")
        .select("id")
        .eq("user_id", userId)
        .eq("tree_id", input.tree_id)
        .eq("status", "pending")
        .limit(1);
      if (error) return databaseError(c, error);
      if (data && data.length > 0) {
        return fail(c, 409, "already_reported", ALREADY_REPORTED);
      }
    } else {
      // New trees already reported a few metres away, oldest first.
      const [minLng, minLat, maxLng, maxLat] = boxAround(
        input.location,
        DUPLICATE_RADIUS_M,
      );
      const { data, error } = await db
        .from("tree_contributions")
        .select("id, user_id, lat, lng, status")
        .eq("kind", "new")
        .neq("status", "rejected")
        .gte("lat", minLat)
        .lte("lat", maxLat)
        .gte("lng", minLng)
        .lte("lng", maxLng)
        .order("created_at", { ascending: true })
        .limit(20)
        .returns<
          {
            id: string;
            user_id: string;
            lat: number;
            lng: number;
            status: string;
          }[]
        >();
      if (error) return databaseError(c, error);
      const close = (data ?? []).filter(
        (row) => metresBetween(row, input.location) <= DUPLICATE_RADIUS_M,
      );
      if (
        close.some((row) => row.user_id === userId && row.status === "pending")
      ) {
        return fail(c, 409, "already_reported", ALREADY_REPORTED);
      }
      duplicateOf = close[0]?.id ?? null;
    }

    const { data, error } = await db
      .from("tree_contributions")
      .insert({
        // From the verified token, never from the body.
        user_id: userId,
        kind: input.kind,
        tree_id: input.tree_id ?? null,
        // The מזעץ: the יע"ד tree's own id, or made from the pin.
        tree_code:
          input.tree_id && TREE_CODE_PATTERN.test(input.tree_id)
            ? input.tree_id
            : treeCode(input.location.lat, input.location.lng),
        dataset_species: datasetSpecies,
        rarity,
        lat: input.location.lat,
        lng: input.location.lng,
        // Which city's leaderboard it counts on (none outside them all).
        city: cityIdAt(input.location),
        photo_path: input.photo_path,
        photo_lat: input.photo_location.lat,
        photo_lng: input.photo_location.lng,
        photo_accuracy_m: input.photo_accuracy_m,
        captured_at: input.captured_at,
        species: input.species ?? null,
        condition: input.condition ?? null,
        comment: input.comment ?? null,
        photo_licence: input.photo_licence ?? null,
        duplicate_of: duplicateOf,
        // Always: a reviewer decides. Never taken from the body.
        status: "pending",
        ai_status: recognizer ? "queued" : "skipped",
      })
      .select(COLUMNS)
      .single<{ id: string }>();

    if (error) return databaseError(c, error);

    if (recognizer) {
      const job = recognizeContribution(c.env, data.id, recognizer);
      try {
        c.executionCtx.waitUntil(job);
      } catch {
        // No execution context (tests, Node): it just runs.
      }
    }

    const phone = {
      ...input.photo_location,
      accuracy: input.photo_accuracy_m,
    };
    const source = { contribution_id: data.id };
    const award =
      input.tree_id && treeAt
        ? await awardCheck(db, {
            userId,
            source,
            treeId: input.tree_id,
            tree: treeAt,
            phone,
            species: datasetSpecies,
            rare: rarity !== null,
          })
        : await awardClaim(db, {
            userId,
            source,
            kind: "new_tree",
            treeId: null,
            at: input.location,
            phone,
          });
    return c.json({ ...data, award }, 201);
  });

function databaseError(c: Parameters<typeof fail>[0], error: unknown) {
  console.error("tree contribution failed:", error);
  return fail(c, 500, "database_error", "Could not save the tree.");
}
