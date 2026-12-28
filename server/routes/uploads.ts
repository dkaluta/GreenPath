import { photoPathSchema } from "@shared/schemas/verification";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import {
  IMAGE_BUCKET,
  IMAGE_URL_TTL_SECONDS,
  MAX_IMAGE_BYTES,
  sniffImageType,
} from "../lib/storage";
import { createAdminClient } from "../lib/supabase";

const MAX_MB = MAX_IMAGE_BYTES / 1024 / 1024;

/*
 * Uploading an image.
 *
 * The browser posts a form with one field, `file`. We check it, store it,
 * and return where it went plus a link to show it with.
 *
 * On the size limit: Cloudflare gives each request about 10ms of CPU.
 * Waiting on the network is free, but unpacking the upload is not. We cap
 * at 5 MB and reject anything bigger before unpacking it, so an oversized
 * request costs almost nothing.
 */
export const uploads = new Hono<AppEnv>()
  .post("/", async (c) => {
    // Reject obvious oversize from the header, before reading the body.
    if (Number(c.req.header("Content-Length") ?? 0) > MAX_IMAGE_BYTES) {
      return fail(
        c,
        413,
        "file_too_large",
        `The file is too big. The maximum is ${MAX_MB} MB.`,
      );
    }

    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return fail(
        c,
        400,
        "missing_file",
        'No file was sent in the "file" field.',
      );
    }
    if (file.size === 0) {
      return fail(c, 400, "empty_file", "The file is empty.");
    }
    // Check the real size too, in case Content-Length was missing or lied.
    if (file.size > MAX_IMAGE_BYTES) {
      return fail(
        c,
        413,
        "file_too_large",
        `The file is too big. The maximum is ${MAX_MB} MB.`,
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    // What the file REALLY is. Renaming report.pdf to photo.jpg does not
    // make it an image.
    const type = sniffImageType(bytes);
    if (!type) {
      return fail(
        c,
        415,
        "unsupported_type",
        "Only images can be uploaded (JPEG, PNG, GIF or WebP).",
      );
    }

    // Store it under the uploader's own folder, with a random name.
    const extension =
      type === "image/jpeg" ? "jpg" : type.replace("image/", "");
    const path = `${c.get("user").id}/${crypto.randomUUID()}.${extension}`;

    const storage = createAdminClient(c.env).storage.from(IMAGE_BUCKET);
    const { error } = await storage.upload(path, bytes, { contentType: type });
    if (error) {
      console.error("upload failed:", error);
      return fail(
        c,
        500,
        "upload_failed",
        "The upload failed. Please try again.",
      );
    }

    // Send back a link too, so the form can show the image straight away.
    const { data } = await storage.createSignedUrl(path, IMAGE_URL_TTL_SECONDS);

    return c.json({ path, url: data?.signedUrl ?? null }, 201);
  })

  /*
   * DELETE /api/uploads { path } - takes back a photo just taken, before it
   * was sent with anything ("delete" on the camera's preview). Only the
   * uploader's own, and only while nothing uses it: a photo already sent
   * with a check or a report is deleted with it (DELETE
   * /api/collection/photos), so no record is left pointing at nothing.
   */
  .delete(
    "/",
    validate("json", z.object({ path: photoPathSchema })),
    async (c) => {
      const { path } = c.req.valid("json");
      const userId = c.get("user").id;
      if (!path.startsWith(`${userId}/`)) {
        return fail(c, 404, "not_found", "There is no such photo.");
      }

      const db = createAdminClient(c.env);
      const [checks, reports, angles, events] = await Promise.all([
        db
          .from("tree_verifications")
          .select("id")
          .or(`tree_photo_path.eq.${path},leaves_photo_path.eq.${path}`)
          .limit(1),
        db
          .from("tree_contributions")
          .select("id")
          .eq("photo_path", path)
          .limit(1),
        db
          .from("tree_contribution_photos")
          .select("id")
          .eq("photo_path", path)
          .limit(1),
        db.from("events").select("id").eq("image_path", path).limit(1),
      ]);
      if (checks.error || reports.error || angles.error || events.error) {
        console.error(
          "upload delete lookup failed:",
          checks.error ?? reports.error ?? angles.error ?? events.error,
        );
        return fail(c, 500, "database_error", "Could not delete the photo.");
      }
      if (
        checks.data.length ||
        reports.data.length ||
        angles.data.length ||
        events.data.length
      ) {
        return fail(
          c,
          409,
          "in_use",
          "This photo was already sent. Delete it from your garden instead.",
        );
      }

      const tag = await db.from("tree_photos").delete().eq("photo_path", path);
      if (tag.error) console.error("delete geotag failed:", tag.error);
      const { error } = await db.storage.from(IMAGE_BUCKET).remove([path]);
      if (error) {
        console.error("upload delete failed:", error);
        return fail(c, 500, "delete_failed", "Could not delete the photo.");
      }
      return c.body(null, 204);
    },
  );
