import { PLASTIC_CHAIR_TREE } from "@shared/demo";
import type { CreateContributionInput } from "@shared/schemas/contribution";
import { afterEach, describe, expect, it, vi } from "vitest";

// The real client would need Supabase's settings; no request gets that far.
vi.mock("../../lib/supabase", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));

const { sendContribution } = await import("./hooks");

const report = (tree_id: string | null): CreateContributionInput => ({
  kind: tree_id ? "confirm" : "new",
  tree_id,
  location: { lat: 31.781, lng: 35.2233 },
  photo_path: "demo",
  photo_location: { lat: 31.781, lng: 35.2233 },
  photo_accuracy_m: 12,
  captured_at: "2026-12-02T10:00:00.000Z",
});

afterEach(() => vi.unstubAllGlobals());

describe("sendContribution", () => {
  it("never sends a demo tree's report", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const post = vi.fn();
    const saved = await sendContribution(report(PLASTIC_CHAIR_TREE.code), post);
    expect(saved.tree_code).toBe(PLASTIC_CHAIR_TREE.code);
    expect(post).not.toHaveBeenCalled();
    // Nor through the default sender.
    await sendContribution(report(PLASTIC_CHAIR_TREE.code));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends real reports", async () => {
    const post = vi.fn(async () => ({ id: "1" }) as never);
    await sendContribution(report("8G4P3QMF+MV8Q"), post);
    await sendContribution(report(null), post);
    expect(post).toHaveBeenCalledTimes(2);
  });
});
