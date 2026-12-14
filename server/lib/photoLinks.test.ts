import { describe, expect, it } from "vitest";
import { photoLinkSigner, photoLinkValid } from "./photoLinks";

/* Signed photo links: only this server's key makes one, and they expire. */

const env = { SUPABASE_SECRET_KEY: "sb_secret_test" };
const NOW = Date.parse("2026-12-14T12:00:00Z");

async function link(id = "c1") {
  const sign = await photoLinkSigner(env, "https://greenpath.test", NOW);
  const url = new URL(await sign(id));
  return {
    url,
    expires: Number(url.searchParams.get("expires")),
    sig: url.searchParams.get("sig") ?? "",
  };
}

describe("photo links", () => {
  it("point at this server's photo route", async () => {
    const { url } = await link();
    expect(url.origin + url.pathname).toBe(
      "https://greenpath.test/api/photos/c1",
    );
  });

  it("are valid until they expire", async () => {
    const { expires, sig } = await link();
    expect(await photoLinkValid(env, "c1", expires, sig, NOW)).toBe(true);
    const later = (expires + 1) * 1000;
    expect(await photoLinkValid(env, "c1", expires, sig, later)).toBe(false);
  });

  it("are for one photo, and from one key", async () => {
    const { expires, sig } = await link();
    expect(await photoLinkValid(env, "c2", expires, sig, NOW)).toBe(false);
    expect(await photoLinkValid(env, "c1", expires + 60, sig, NOW)).toBe(false);
    expect(
      await photoLinkValid(
        { SUPABASE_SECRET_KEY: "other" },
        "c1",
        expires,
        sig,
        NOW,
      ),
    ).toBe(false);
    expect(await photoLinkValid(env, "c1", expires, "zz", NOW)).toBe(false);
    expect(
      await photoLinkValid(
        { SUPABASE_SECRET_KEY: "" },
        "c1",
        expires,
        sig,
        NOW,
      ),
    ).toBe(false);
  });
});
