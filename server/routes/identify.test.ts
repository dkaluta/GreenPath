import { CHRISTMAS_TREE, PLASTIC_CHAIR_TREE } from "@shared/demo";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import type { Recognition, TreeRecognizer } from "../lib/treeRecognition";
import { createIdentifyRoutes } from "./identify";

/*
 * What these guard: only the person's own photo; the geotag is kept; and
 * a check is never held up, whatever fails.
 */

type Result = { data?: unknown; error?: unknown; count?: number };
const writes: { op: string; values: Record<string, unknown> }[] = [];
let results: Record<string, Result> = {};

function query() {
  let op = "select";
  const builder: object = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          const result = { data: null, error: null, count: 0, ...results[op] };
          return (resolve: (v: unknown) => void) => resolve(result);
        }
        return (...args: unknown[]) => {
          if (prop === "single") op = "single";
          if (prop === "insert" || prop === "update") {
            op = prop;
            writes.push({ op, values: args[0] as Record<string, unknown> });
          }
          return builder;
        };
      },
    },
  );
  return builder;
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);

vi.mock("../lib/supabase", () => ({
  createAdminClient: () => ({
    from: query,
    storage: {
      from: () => ({
        download: async () => ({ data: new Blob([JPEG]), error: null }),
      }),
    },
  }),
}));

const ME = "11111111-1111-4111-8111-111111111111";
const PHOTO = `${ME}/22222222-2222-4222-8222-222222222222.jpg`;
const place = { lat: 32.07, lng: 34.78 };

vi.mock("./trees", () => ({
  findTrees: async () => ({
    trees: [
      { id: "tlv-1", lat: 32.07, lng: 34.78, species_en: null, genus: null },
    ],
  }),
}));

const olive: Recognition = {
  is_tree: true,
  species: "Olea europaea",
  species_he: "זית אירופי",
  confidence: 0.9,
  others: [],
  matches_dataset: null,
  condition: null,
  notes: null,
};

function ask(
  recognize: TreeRecognizer["recognize"] | null,
  body: Record<string, unknown> = {},
) {
  return new Hono<AppEnv>()
    .use(async (c, next) => {
      c.set("user", { id: ME });
      await next();
    })
    .route(
      "/",
      createIdentifyRoutes(() =>
        recognize ? { name: "test", recognize } : null,
      ),
    )
    .request("/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        photo_path: PHOTO,
        tree_id: "tlv-1",
        location: place,
        geotag: { ...place, accuracy_m: 6 },
        ...body,
      }),
    });
}

beforeEach(() => {
  writes.length = 0;
  results = {};
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/identify", () => {
  it("answers the species, and keeps the geotag and the answer", async () => {
    const recognize = vi.fn(async () => olive);
    const res = await ask(recognize);
    expect(await res.json()).toEqual({
      status: "done",
      tree: { id: "tlv-1", ...place, species: null },
      candidates: [
        {
          species: "Olea europaea",
          species_he: "זית אירופי",
          confidence: 0.9,
        },
      ],
    });
    expect(recognize).toHaveBeenCalledWith(
      expect.objectContaining({ context: expect.stringContaining("Taken on") }),
    );
    expect(writes).toMatchObject([
      { op: "insert", values: { ...place, accuracy_m: 6, user_id: ME } },
      { op: "update", values: { ai_species: "Olea europaea" } },
    ]);
  });

  describe("in demo mode", () => {
    const chair: Recognition = {
      ...olive,
      species: PLASTIC_CHAIR_TREE.la,
      species_he: PLASTIC_CHAIR_TREE.he,
      confidence: 0.95,
    };

    it("answers a plastic chair with the demo tree, not the real one", async () => {
      const recognize = vi.fn(async () => chair);
      const body = await (await ask(recognize, { demo: true })).json();
      expect(body).toMatchObject({
        status: "done",
        tree: { id: PLASTIC_CHAIR_TREE.code, species: PLASTIC_CHAIR_TREE.la },
        candidates: [{ species: PLASTIC_CHAIR_TREE.la }],
      });
      expect(recognize).toHaveBeenCalledWith(
        expect.objectContaining({ demo: true }),
      );
      expect(writes[1].values.tree_id).toBe(PLASTIC_CHAIR_TREE.code);
    });

    it("answers the same when the page asks again", async () => {
      results = {
        insert: { error: { code: "23505" } },
        single: {
          data: {
            tree_id: PLASTIC_CHAIR_TREE.code,
            ai_status: "done",
            ai_candidates: [],
          },
        },
      };
      const body = await (await ask(async () => chair, { demo: true })).json();
      expect(body).toMatchObject({ tree: { id: PLASTIC_CHAIR_TREE.code } });
    });

    it("never offers one as a second guess for a real tree", async () => {
      const recognize = async () => ({
        ...olive,
        others: [
          { species: CHRISTMAS_TREE.la, species_he: null, confidence: 0.1 },
        ],
      });
      const body = (await (await ask(recognize, { demo: true })).json()) as {
        tree: { id: string };
        candidates: { species: string }[];
      };
      expect(body.tree.id).toBe("tlv-1");
      expect(body.candidates.map((one) => one.species)).toEqual([
        "Olea europaea",
      ]);
    });

    it("knows no demo tree when it is off", async () => {
      const body = await (await ask(async () => chair)).json();
      expect(body).toMatchObject({ tree: { id: "tlv-1" }, candidates: [] });
    });
  });

  it("offers up to three species, likeliest first, each once", async () => {
    const other = (species: string, confidence: number) => ({
      species,
      species_he: null,
      confidence,
    });
    const res = await ask(async () => ({
      ...olive,
      confidence: 0.4,
      others: [
        other("Quercus ilex", 0.2),
        other("Olea europaea", 0.1),
        other("Ceratonia siliqua", 0.3),
        other("Ficus carica", 0.05),
      ],
    }));
    const { candidates } = (await res.json()) as {
      candidates: { species: string }[];
    };
    const names = candidates.map((one) => one.species);
    expect(names).toEqual([
      "Olea europaea",
      "Ceratonia siliqua",
      "Quercus ilex",
    ]);
    expect(writes[1].values.ai_candidates).toEqual(candidates);
  });

  it("refuses somebody else's photo", async () => {
    const res = await ask(async () => olive, {
      photo_path: PHOTO.replace(ME, "33333333-3333-4333-8333-333333333333"),
    });
    expect(res.status).toBe(403);
    expect(writes).toEqual([]);
  });

  it("names nothing when the photo shows no tree", async () => {
    const res = await ask(async () => ({ ...olive, is_tree: false }));
    expect(await res.json()).toMatchObject({
      status: "done",
      candidates: [],
    });
  });

  it("still answers when recognition fails", async () => {
    const res = await ask(async () => {
      throw new Error("timeout");
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      status: "failed",
      tree: { id: "tlv-1" },
      candidates: [],
    });
  });

  it("does not ask the model when there is none, no table, or the day is used", async () => {
    const recognize = vi.fn(async () => olive);
    expect(await (await ask(null)).json()).toMatchObject({ status: "off" });
    results = { insert: { error: { code: "42P01" } } };
    expect(await (await ask(recognize)).json()).toMatchObject({
      status: "off",
    });
    results = { select: { count: 100 } };
    expect(await (await ask(recognize)).json()).toMatchObject({
      status: "off",
    });
    expect(recognize).not.toHaveBeenCalled();
  });

  it("gives the first answer again for a photo asked about twice", async () => {
    const recognize = vi.fn(async () => olive);
    results = {
      insert: { error: { code: "23505" } },
      single: {
        data: {
          tree_id: "tlv-1",
          ai_status: "done",
          ai_candidates: [
            { species: "Olea europaea", species_he: null, confidence: 0.8 },
          ],
        },
      },
    };
    expect(await (await ask(recognize)).json()).toMatchObject({
      status: "done",
      candidates: [{ species: "Olea europaea", confidence: 0.8 }],
    });
    expect(recognize).not.toHaveBeenCalled();
  });
});
