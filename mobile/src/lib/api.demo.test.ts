import { PLASTIC_CHAIR_TREE } from "@shared/demo";
import type { CreateContributionInput } from "@shared/schemas/contribution";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-constants", () => ({ default: { expoConfig: null } }));

// The API client keeps the fetch it finds when it loads.
const fetch = vi.fn<typeof globalThis.fetch>();
vi.stubGlobal("fetch", fetch);
const { createContribution, createVerification, saveNote } =
  await import("./api");

const report = (tree_id: string): CreateContributionInput => ({
  kind: "confirm",
  tree_id,
  location: { lat: 31.781, lng: 35.2233 },
  photo_path: "demo",
  photo_location: { lat: 31.781, lng: 35.2233 },
  photo_accuracy_m: 12,
  captured_at: "2026-12-02T10:00:00.000Z",
});

beforeEach(() => fetch.mockReset());

describe("createContribution on the phone", () => {
  it("never sends a demo tree's report", async () => {
    const saved = await createContribution(report(PLASTIC_CHAIR_TREE.code));
    expect(saved.species).toBe("עץ כיסא פלסטיק");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends real reports", async () => {
    fetch.mockResolvedValue(new Response("{}", { status: 500 }));
    await expect(createContribution(report("8G4P3QMF+MV8Q"))).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
    expect(String(fetch.mock.calls[0][0])).toMatch(/\/api\/contributions$/);
  });
});

describe("a check of a demo tree on the phone", () => {
  it("is answered here, note and all; only its photo is deleted", async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }));
    const photo =
      "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg";
    const saved = await createVerification({
      tree_id: PLASTIC_CHAIR_TREE.code,
      species: PLASTIC_CHAIR_TREE.la,
      answer: "same",
      tree_photo_path: photo,
    });
    expect(saved).toMatchObject({ species: "Sella monoblocca", award: null });
    await saveNote(PLASTIC_CHAIR_TREE.code, { text: "x" });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(String(fetch.mock.calls[0][0])).toMatch(/\/api\/uploads$/);
    expect(fetch.mock.calls[0][1]?.method).toBe("DELETE");
  });
});
