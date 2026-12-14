import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { stripJpegMetadata } from "../lib/jpeg";
import { photoLinkValid } from "../lib/photoLinks";
import { IMAGE_BUCKET, sniffImageType } from "../lib/storage";
import { createAdminClient } from "../lib/supabase";

/*
 * GET /api/photos/:id?expires=&sig= - the photo of an approved tree report,
 * from a link in the export for יער עירוני דיגיטלי (lib/photoLinks.ts).
 * Public: the signature is the permission, so a volunteer can open it from
 * a spreadsheet.
 *
 * Checked again on every request, so a link stops working once the report
 * is no longer approved: only reports whose sender agreed to CC BY 4.0
 * (photo_licence) are served, and only as a JPEG with its metadata taken
 * out (lib/jpeg.ts), so the photo says nothing of where or when it was
 * taken beyond what the export already lists.
 */

const GONE = "This link has expired or is not valid.";

export const photos = new Hono<AppEnv>().get(
  "/:id",
  validate(
    "query",
    z.object({
      expires: z.coerce.number().int(),
      sig: z.string().max(128),
    }),
  ),
  async (c) => {
    const id = c.req.param("id");
    const { expires, sig } = c.req.valid("query");
    if (!(await photoLinkValid(c.env, id, expires, sig))) {
      return fail(c, 403, "link_invalid", GONE);
    }

    const db = createAdminClient(c.env);
    const { data: row, error } = await db
      .from("tree_contributions")
      .select("photo_path, status, photo_licence")
      .eq("id", id)
      .maybeSingle<{
        photo_path: string;
        status: string;
        photo_licence: string | null;
      }>();
    if (error) throw error;
    if (!row || row.status !== "approved" || !row.photo_licence) {
      return fail(c, 404, "not_found", "There is no such photo to share.");
    }

    const { data: blob, error: downloadError } = await db.storage
      .from(IMAGE_BUCKET)
      .download(row.photo_path);
    if (downloadError || !blob) {
      return fail(c, 404, "not_found", "There is no such photo to share.");
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // The app's cameras only make JPEGs; anything else is not shared.
    const clean =
      sniffImageType(bytes) === "image/jpeg" ? stripJpegMetadata(bytes) : null;
    if (!clean) {
      return fail(c, 415, "unsupported_photo", "This photo cannot be shared.");
    }

    c.header("Content-Type", "image/jpeg");
    c.header("Content-Disposition", `inline; filename="greenpath-${id}.jpg"`);
    // Volunteers' browsers may keep it; nobody in between.
    c.header("Cache-Control", "private, max-age=86400");
    c.header("X-Content-Type-Options", "nosniff");
    return c.body(clean);
  },
);
