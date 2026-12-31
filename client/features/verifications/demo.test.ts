import { PLASTIC_CHAIR_TREE } from "@shared/demo";
import { afterEach, describe, expect, it, vi } from "vitest";

// The real client would need Supabase's settings.
vi.mock("../../lib/supabase", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));

const { sendVerification } = await import("./hooks");

afterEach(() => vi.unstubAllGlobals());

describe("sendVerification", () => {
  it("never sends a check of a demo tree", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const saved = await sendVerification({
      tree_id: PLASTIC_CHAIR_TREE.code,
      species: PLASTIC_CHAIR_TREE.la,
      answer: "same",
    });
    expect(saved).toMatchObject({
      tree_id: PLASTIC_CHAIR_TREE.code,
      answer: "same",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends a real one", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    fetch.mockResolvedValue(Response.json({ id: "1" }));
    vi.stubGlobal("fetch", fetch);
    await sendVerification({ tree_id: "8G4P3QMF+MV8Q", answer: "no_tree" });
    expect(fetch.mock.calls[0][0]).toBe("/api/verifications");
  });
});
