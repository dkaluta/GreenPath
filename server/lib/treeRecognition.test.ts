import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  recognizeContribution,
  type Recognition,
  type TreeRecognizer,
} from "./treeRecognition";

/*
 * The recognition job with a stand-in recognizer, database and tree data:
 * it hands the recognizer the photo and the dataset's species, and stores a
 * valid answer, or "failed" for anything else.
 */

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
let row: Record<string, unknown> | null;
const updates: Record<string, unknown>[] = [];

vi.mock("./supabase", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: row, error: null }) }),
      }),
      update: (values: Record<string, unknown>) => ({
        eq: async () => {
          updates.push(values);
          return { error: null };
        },
      }),
    }),
    storage: {
      from: () => ({
        download: async () => ({ data: new Blob([JPEG]), error: null }),
      }),
    },
  }),
}));

vi.mock("../routes/trees", () => ({
  findTrees: async () => ({
    trees: [
      {
        id: "T1",
        lat: 32.07,
        lng: 34.81,
        species_he: "פיקוס השדרות",
        species_en: "Ficus microcarpa",
        genus: "Ficus",
        height_m: null,
        canopy_m2: null,
        source: "survey",
      },
    ],
    cities: [],
    truncated: false,
  }),
}));

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "" };

function recognizer(answer: unknown): TreeRecognizer & { seen: unknown[] } {
  const seen: unknown[] = [];
  return {
    name: "test-model",
    seen,
    recognize: async (input) => {
      seen.push(input);
      return answer as Recognition;
    },
  };
}

beforeEach(() => {
  updates.length = 0;
  row = {
    id: "c1",
    tree_id: "T1",
    lat: 32.07,
    lng: 34.81,
    photo_path: "u/p.jpg",
  };
});

describe("recognizeContribution", () => {
  it("compares the photo with the dataset's species and stores the answer", async () => {
    const r = recognizer({
      is_tree: true,
      species: "Ficus microcarpa",
      confidence: 0.9,
      matches_dataset: "yes",
      condition: "healthy",
      notes: null,
    });
    await recognizeContribution(env, "c1", r);
    expect(r.seen[0]).toMatchObject({
      mediaType: "image/jpeg",
      expected: { species_en: "Ficus microcarpa" },
    });
    expect(updates[0]).toMatchObject({
      ai_status: "done",
      ai_species: "Ficus microcarpa",
      ai_matches_dataset: "yes",
      ai_model: "test-model",
    });
  });

  it("has nothing to compare for a new tree", async () => {
    row = { ...row, tree_id: null };
    const r = recognizer({
      is_tree: true,
      species: null,
      confidence: null,
      matches_dataset: "yes",
      condition: null,
      notes: null,
    });
    await recognizeContribution(env, "c1", r);
    expect(r.seen[0]).toMatchObject({ expected: null });
    expect(updates[0]).toMatchObject({ ai_matches_dataset: null });
  });

  it("records a failure instead of throwing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await recognizeContribution(env, "c1", recognizer({ is_tree: "maybe" }));
    expect(updates[0]).toMatchObject({ ai_status: "failed" });
  });
});
