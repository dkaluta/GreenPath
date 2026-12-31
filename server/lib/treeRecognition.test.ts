import { DEMO_TREES } from "@shared/demo";
import type Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLAUDE_MODEL,
  claudeRecognizer,
  describeExpected,
  recognizeContribution,
  recognizerFor,
  type Recognition,
  type TreeRecognizer,
} from "./treeRecognition";

/*
 * The recognition job with a stand-in recognizer, database and tree data:
 * it hands the recognizer the photo and the dataset's species, and stores a
 * valid answer, or "failed" for anything else. The Claude recognizer is
 * tested with a stand-in SDK client: nothing here calls the API.
 */

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
let row: Record<string, unknown> | null;
let extras: { photo_path: string }[] = [];
const updates: Record<string, unknown>[] = [];

vi.mock("./supabase", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "tree_contribution_photos"
            ? {
                order: () => ({
                  limit: () => ({
                    returns: async () => ({ data: extras, error: null }),
                  }),
                }),
              }
            : { single: async () => ({ data: row, error: null }) },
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
  extras = [];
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
      species_he: "פיקוס השדרות",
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
      ai_species_he: "פיקוס השדרות",
      ai_matches_dataset: "yes",
      ai_model: "test-model",
    });
  });

  it("looks at the other angles people added, together", async () => {
    extras = [{ photo_path: "v/a.jpg" }, { photo_path: "w/b.jpg" }];
    const r = recognizer({
      is_tree: true,
      species: "Ficus microcarpa",
      species_he: "פיקוס השדרות",
      confidence: 0.95,
      matches_dataset: "yes",
      condition: "healthy",
      notes: null,
    });
    await recognizeContribution(env, "c1", r);
    const seen = r.seen[0] as { more: unknown[] };
    expect(seen.more).toHaveLength(2);
    expect(updates[0]).toMatchObject({
      ai_status: "done",
      ai_confidence: 0.95,
    });
  });

  it("has nothing to compare for a new tree", async () => {
    row = { ...row, tree_id: null };
    const r = recognizer({
      is_tree: true,
      species: null,
      species_he: null,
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

const ANSWER: Recognition = {
  is_tree: true,
  species: "Ficus microcarpa",
  species_he: "פיקוס השדרות",
  confidence: 0.8,
  others: [],
  matches_dataset: "yes",
  condition: "healthy",
  notes: "עלים צפופים וגזע אפור.",
};

/** A stand-in for the SDK client: records the request, returns `reply`. */
function fakeClient(reply: Record<string, unknown>) {
  const requests: Record<string, unknown>[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (params: Record<string, unknown>) => {
          requests.push(params);
          return { stop_reason: "end_turn", stop_details: null, ...reply };
        },
      },
    },
  };
  return { client: client as unknown as Anthropic, requests };
}

const INPUT = {
  photo: JPEG,
  mediaType: "image/jpeg",
  expected: {
    species_en: "Ficus microcarpa",
    species_he: null,
    genus: "Ficus",
  },
};

describe("recognizerFor", () => {
  it("is off without ANTHROPIC_API_KEY", () => {
    expect(recognizerFor(env)).toBeNull();
    expect(recognizerFor({ ...env, ANTHROPIC_API_KEY: "  " })).toBeNull();
  });

  it("uses Claude when the key is set", () => {
    expect(recognizerFor({ ...env, ANTHROPIC_API_KEY: "sk-test" })?.name).toBe(
      CLAUDE_MODEL,
    );
  });
});

describe("claudeRecognizer", () => {
  it("sends the photo and the dataset's species, and returns the answer", async () => {
    const { client, requests } = fakeClient({ parsed_output: ANSWER });
    await expect(claudeRecognizer(client).recognize(INPUT)).resolves.toEqual(
      ANSWER,
    );
    const request = requests[0] as {
      model: string;
      output_config: { format: { type: string } };
      messages: { content: Record<string, unknown>[] }[];
    };
    expect(request.model).toBe(CLAUDE_MODEL);
    expect(request.output_config.format.type).toBe("json_schema");
    const [image, text] = request.messages[0].content;
    expect(image).toMatchObject({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: Buffer.from(JPEG).toString("base64"),
      },
    });
    expect(text.text).toContain("Ficus microcarpa");
  });

  it("knows the plastic chair and the Christmas tree in demo mode alone", async () => {
    const { client, requests } = fakeClient({ parsed_output: ANSWER });
    await claudeRecognizer(client).recognize(INPUT);
    await claudeRecognizer(client).recognize({ ...INPUT, demo: true });
    const [usual, demo] = requests.map((r) => (r as { system: string }).system);
    for (const { la, he } of DEMO_TREES) {
      expect(usual).not.toContain(la);
      expect(demo).toContain(la);
      expect(demo).toContain(he);
    }
    expect(demo.startsWith(usual)).toBe(true);
  });

  it("sends every angle of the tree, and says they are the same tree", async () => {
    const { client, requests } = fakeClient({ parsed_output: ANSWER });
    await claudeRecognizer(client).recognize({
      ...INPUT,
      more: [
        { photo: JPEG, mediaType: "image/jpeg" },
        // An angle the API cannot read is left out.
        { photo: JPEG, mediaType: "image/heic" },
      ],
    });
    const content = (
      requests[0] as { messages: { content: Record<string, unknown>[] }[] }
    ).messages[0].content;
    expect(content.filter((part) => part.type === "image")).toHaveLength(2);
    expect(content.at(-1)!.text).toMatch(/^2 photos of the same tree/);
  });

  it("throws on a refusal, so the job records a failure", async () => {
    const { client } = fakeClient({
      stop_reason: "refusal",
      stop_details: { type: "refusal", category: "cyber" },
      parsed_output: null,
    });
    await expect(claudeRecognizer(client).recognize(INPUT)).rejects.toThrow(
      /declined/,
    );
  });

  it("throws when there is no parsed answer", async () => {
    const { client } = fakeClient({
      stop_reason: "max_tokens",
      parsed_output: null,
    });
    await expect(claudeRecognizer(client).recognize(INPUT)).rejects.toThrow(
      /no answer/,
    );
  });

  it("does not send image types Claude cannot read", async () => {
    const { client, requests } = fakeClient({ parsed_output: ANSWER });
    await expect(
      claudeRecognizer(client).recognize({ ...INPUT, mediaType: "image/heic" }),
    ).rejects.toThrow(/unsupported/);
    expect(requests).toHaveLength(0);
  });

  it("ends as failed in the job when the API errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const client = {
      beta: {
        messages: {
          parse: async () => {
            throw new Error("529 overloaded");
          },
        },
      },
    } as unknown as Anthropic;
    await recognizeContribution(env, "c1", claudeRecognizer(client));
    expect(updates[0]).toMatchObject({
      ai_status: "failed",
      ai_model: CLAUDE_MODEL,
    });
  });
});

describe("describeExpected", () => {
  it("says when there is nothing to compare", () => {
    expect(describeExpected(null)).toContain("matches_dataset is null");
  });

  it("names what the dataset has", () => {
    expect(
      describeExpected({
        species_en: null,
        species_he: "מכנף נאה",
        genus: "Tipuana",
      }),
    ).toMatch(/genus Tipuana; Hebrew name מכנף נאה/);
  });
});
