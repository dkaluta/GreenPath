import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { photoLinkSigner } from "../lib/photoLinks";
import { photos } from "./photos";

/*
 * GET /api/photos/:id: a signed link gets the photo of an approved, licensed
 * report, without its EXIF; anything else gets nothing.
 */

let row: {
  photo_path: string;
  status: string;
  photo_licence: string | null;
} | null;
let file: Uint8Array<ArrayBuffer> | null;

vi.mock("../lib/supabase", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: row, error: null }),
        }),
      }),
    }),
    storage: {
      from: () => ({
        download: async () =>
          file
            ? { data: new Blob([file]), error: null }
            : { data: null, error: new Error("missing") },
      }),
    },
  }),
}));

const env = {
  SUPABASE_URL: "https://x.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
};
const app = new Hono<AppEnv>().route("/api/photos", photos);

const exif = [0xff, 0xe1, 0x00, 0x0a, ...new TextEncoder().encode("Exif\0GPS")];
const picture = [0xff, 0xda, 0x00, 0x03, 0x01, 0x42, 0xff, 0xd9];
const JPEG = new Uint8Array([0xff, 0xd8, ...exif, ...picture]);

async function link(id = "c1") {
  const sign = await photoLinkSigner(env, "http://localhost");
  const url = new URL(await sign(id));
  return url.pathname + url.search;
}

beforeEach(() => {
  row = {
    photo_path: "u1/tree.jpg",
    status: "approved",
    photo_licence: "CC-BY-4.0",
  };
  file = JPEG;
});

describe("GET /api/photos/:id", () => {
  it("serves the photo without its EXIF", async () => {
    const res = await app.request(await link(), {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    const body = new Uint8Array(await res.arrayBuffer());
    expect(body).toEqual(new Uint8Array([0xff, 0xd8, ...picture]));
  });

  it("refuses a link it did not sign, or for another photo", async () => {
    const forged = (await link()).replace(/sig=[0-9a-f]+/, "sig=00");
    expect((await app.request(forged, {}, env)).status).toBe(403);
    const other = (await link("c1")).replace("/c1?", "/c2?");
    expect((await app.request(other, {}, env)).status).toBe(403);
  });

  it("serves nothing once the report is not approved, or had no licence", async () => {
    row = { ...row!, status: "rejected" };
    expect((await app.request(await link(), {}, env)).status).toBe(404);
    row = { ...row, status: "approved", photo_licence: null };
    expect((await app.request(await link(), {}, env)).status).toBe(404);
    row = null;
    expect((await app.request(await link(), {}, env)).status).toBe(404);
  });

  it("does not share a file that is not a JPEG", async () => {
    file = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
    expect((await app.request(await link(), {}, env)).status).toBe(415);
  });
});
