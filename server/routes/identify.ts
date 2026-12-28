import {
  boxAround,
  MATCH_RADIUS_M,
  metresBetween,
} from "@shared/schemas/contribution";
import {
  type Identification,
  IDENTIFY_PER_DAY,
  identifyInputSchema,
} from "@shared/schemas/identify";
import { Hono, type Context } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { type Candidate, matchTree } from "../lib/matchTree";
import { ownsPhotos } from "../lib/photos";
import { IMAGE_BUCKET, sniffImageType } from "../lib/storage";
import { createAdminClient } from "../lib/supabase";
import {
  type Recognition,
  recognitionSchema,
  recognizerFor,
  type TreeRecognizer,
} from "../lib/treeRecognition";
import { describeNearby, describeSeason } from "../lib/treeSeason";
import { findTrees } from "./trees";

/*
 * POST /api/identify - which tree a photo just taken to check one shows.
 * The app calls it between the camera and the match screen, which then asks
 * about the species it found.
 *
 * It keeps the photo's geotag (tree_photos), picks the tree by it
 * (lib/matchTree.ts), and asks image recognition for the species, giving it
 * the date, what flowers or fruits then, and the species around. Whatever
 * fails, the answer is still 200 with the tree asked about, so a person's
 * check never waits on this: recognition is a help, not a gate.
 */

/** The app moves on without an answer after about this long. */
const TIMEOUT_MS = 12_000;

const COLUMNS =
  "tree_id, ai_status, ai_species, ai_species_he, ai_confidence, ai_is_tree";
type Row = {
  tree_id: string | null;
  ai_status: string;
  ai_species: string | null;
  ai_species_he: string | null;
  ai_confidence: number | null;
  ai_is_tree: boolean | null;
};

export function createIdentifyRoutes(
  getRecognizer: (c: Context<AppEnv>) => TreeRecognizer | null = (c) =>
    recognizerFor(c.env, { timeoutMs: TIMEOUT_MS }),
) {
  return new Hono<AppEnv>().post(
    "/",
    validate("json", identifyInputSchema),
    async (c) => {
      const input = c.req.valid("json");
      if (!ownsPhotos(c, input.photo_path)) {
        return fail(c, 403, "forbidden", "That photo was not uploaded by you.");
      }
      const userId = c.get("user").id;
      const db = createAdminClient(c.env);
      const geotag = input.geotag ?? null;
      const now = new Date();

      const around = geotag ?? input.location;
      const nearby: Candidate[] = await findTrees(
        c.env,
        boxAround(around, MATCH_RADIUS_M),
      )
        .then(({ trees }) =>
          trees.map(({ id, lat, lng, species_en, genus }) => ({
            id,
            lat,
            lng,
            species: species_en ?? genus,
          })),
        )
        .catch(() => []);
      const asked: Candidate = nearby.find((t) => t.id === input.tree_id) ?? {
        id: input.tree_id,
        ...input.location,
        species: null,
      };
      const answer = (
        status: Identification["status"],
        tree: Candidate,
        seen: Pick<
          Recognition,
          "species" | "species_he" | "confidence" | "is_tree"
        > | null = null,
      ) => {
        const found = seen?.is_tree ? seen : null;
        return c.json({
          status,
          tree,
          species: found?.species ?? null,
          species_he: found?.species_he ?? null,
          confidence: found?.confidence ?? null,
        } satisfies Identification);
      };
      const byPlace = matchTree(asked, nearby, geotag);

      const dayAgo = new Date(now.getTime() - 24 * 3600_000).toISOString();
      const { count, error: countError } = await db
        .from("tree_photos")
        .select("photo_path", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", dayAgo);
      const recognizer =
        countError || (count ?? 0) >= IDENTIFY_PER_DAY
          ? null
          : getRecognizer(c);

      // The geotag first: it is kept whether or not recognition runs.
      const { error } = await db.from("tree_photos").insert({
        photo_path: input.photo_path,
        user_id: userId,
        lat: geotag?.lat ?? null,
        lng: geotag?.lng ?? null,
        accuracy_m: geotag?.accuracy_m ?? null,
        asked_tree_id: input.tree_id,
        tree_id: byPlace.id,
        ai_status: recognizer ? "queued" : "skipped",
      });
      if (error?.code === "23505") {
        // Asked before, by a page that reloaded: the same answer again.
        const { data } = await db
          .from("tree_photos")
          .select(COLUMNS)
          .eq("photo_path", input.photo_path)
          .single<Row>();
        if (data?.ai_status !== "done") return answer("failed", byPlace);
        return answer(
          "done",
          [asked, ...nearby].find((t) => t.id === data.tree_id) ?? byPlace,
          {
            is_tree: data.ai_is_tree === true,
            species: data.ai_species,
            species_he: data.ai_species_he,
            confidence: data.ai_confidence,
          },
        );
      }
      if (error) {
        // Without the row there is no cap on the day, so no recognition.
        console.error("save photo geotag failed:", error);
        return answer("off", byPlace);
      }
      if (!recognizer) return answer("off", byPlace);

      try {
        const { data: blob, error: downloadError } = await db.storage
          .from(IMAGE_BUCKET)
          .download(input.photo_path);
        if (downloadError || !blob)
          throw downloadError ?? new Error("no photo");
        const photo = new Uint8Array(await blob.arrayBuffer());
        const mediaType = sniffImageType(photo);
        if (!mediaType) throw new Error("the photo is not an image");

        const seen = recognitionSchema.parse(
          await recognizer.recognize({
            photo,
            mediaType,
            expected: byPlace.species
              ? {
                  species_en: byPlace.species,
                  species_he: null,
                  genus: null,
                }
              : null,
            context: [
              describeSeason(now),
              describeNearby(
                nearby
                  .filter((tree) => tree.id !== byPlace.id)
                  .map((tree) => ({
                    species: tree.species,
                    metres: metresBetween(around, tree),
                  }))
                  .sort((a, b) => a.metres - b.metres),
              ),
            ]
              .filter(Boolean)
              .join(" "),
          }),
        );
        const tree = matchTree(
          asked,
          nearby,
          geotag,
          seen.is_tree ? seen.species : null,
        );
        const { error: updateError } = await db
          .from("tree_photos")
          .update({
            tree_id: tree.id,
            ai_status: "done",
            ai_is_tree: seen.is_tree,
            ai_species: seen.species,
            ai_species_he: seen.species_he,
            ai_confidence: seen.confidence,
            ai_model: recognizer.name,
          })
          .eq("photo_path", input.photo_path);
        if (updateError) console.error("save identification:", updateError);
        return answer("done", tree, seen);
      } catch (err) {
        console.error("identify failed:", err);
        await db
          .from("tree_photos")
          .update({ ai_status: "failed", ai_model: recognizer.name })
          .eq("photo_path", input.photo_path);
        return answer("failed", byPlace);
      }
    },
  );
}

export const identify = createIdentifyRoutes();
