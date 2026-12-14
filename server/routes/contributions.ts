import { TREE_CODE_PATTERN, treeCode } from "@shared/treeCode";
import {
  boxAround,
  createContributionSchema,
  DUPLICATE_RADIUS_M,
  MATCH_RADIUS_M,
  MAX_PHOTO_AGE_MIN,
  metresBetween,
} from "@shared/schemas/contribution";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { ownsPhotos } from "../lib/photos";
import { cityIdAt } from "../lib/routing/cities";
import { createAdminClient } from "../lib/supabase";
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
 */

const COLUMNS =
  "id, kind, tree_id, tree_code, lat, lng, species, condition, comment, status, ai_status, duplicate_of, created_at";

/** Phone clocks drift: a photo this far in the future still counts. */
const CLOCK_SKEW_MS = 2 * 60_000;

const ALREADY_REPORTED =
  "You already reported this tree. It is waiting for review.";

export const contributions = new Hono<AppEnv>()

  // POST /api/contributions - send one. Responds 201, status "pending".
  .post("/", validate("json", createContributionSchema), async (c) => {
    const input = c.req.valid("json");
    const userId = c.get("user").id;

    if (!ownsPhotos(c, input.photo_path)) {
      return fail(c, 403, "forbidden", "That photo was not uploaded by you.");
    }

    // Taken just now, there: not an old photo from the gallery.
    const age = Date.now() - Date.parse(input.captured_at);
    if (age > MAX_PHOTO_AGE_MIN * 60_000 || age < -CLOCK_SKEW_MS) {
      return fail(
        c,
        400,
        "stale_photo",
        "The photo was taken too long ago. Please take it again.",
      );
    }

    const db = createAdminClient(c.env);
    const recognizer = recognizerFor(c.env);
    let duplicateOf: string | null = null;
    let datasetSpecies: string | null = null;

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
      datasetSpecies = tree.species_en ?? tree.genus ?? null;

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
    return c.json(data, 201);
  });

function databaseError(c: Parameters<typeof fail>[0], error: unknown) {
  console.error("tree contribution failed:", error);
  return fail(c, 500, "database_error", "Could not save the tree.");
}
