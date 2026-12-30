import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  awardCheck,
  awardClaim,
  awardWalk,
  awayFrom,
  openClaims,
  settleContribution,
} from "./points";

/*
 * Giving points, over a small in-memory database that understands the
 * filters lib/points.ts uses. What these guard: points only by the tree,
 * once a month for each tree, the rest of a report's points only once
 * somebody else confirms it, and a wrong report's points taken back.
 */

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let nextId = 0;

const ME = "me";
const OTHER = "other";
const TREE = { lat: 32.07, lng: 34.81 };
const ago = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

function query(name: string) {
  const all = () => (tables[name] ??= []);
  const tests: ((row: Row) => boolean)[] = [];
  let act: "select" | "delete" | (() => void) = "select";
  let order: { column: string; ascending: boolean } | null = null;
  let limit = Infinity;
  const add = (test: (row: Row) => boolean) => {
    tests.push(test);
    return api;
  };
  const put = (row: Row) =>
    all().push({
      id: `e${nextId++}`,
      created_at: new Date().toISOString(),
      rare: false,
      tree_id: null,
      lat: null,
      lng: null,
      verification_id: null,
      contribution_id: null,
      report_id: null,
      walk_id: null,
      ...row,
    });
  const api = {
    select: () => api,
    returns: () => api,
    eq: (k: string, v: unknown) => add((row) => row[k] === v),
    neq: (k: string, v: unknown) => add((row) => row[k] !== v),
    is: (k: string, v: unknown) => add((row) => (row[k] ?? null) === v),
    in: (k: string, v: unknown[]) => add((row) => v.includes(row[k])),
    gte: (k: string, v: string | number) =>
      add((row) => (row[k] as string | number) >= v),
    lte: (k: string, v: string | number) =>
      add((row) => (row[k] as string | number) <= v),
    order: (column: string, { ascending }: { ascending: boolean }) => {
      order = { column, ascending };
      return api;
    },
    limit: (n: number) => {
      limit = n;
      return api;
    },
    insert: (row: Row | Row[]) => {
      act = () => [row].flat().forEach(put);
      return api;
    },
    upsert: (row: Row) => {
      act = () => {
        const same = [
          "user_id",
          "kind",
          "verification_id",
          "contribution_id",
          "report_id",
        ];
        if (!all().some((have) => same.every((k) => have[k] === row[k])))
          put(row);
      };
      return api;
    },
    delete: () => {
      act = "delete";
      return api;
    },
    then: (resolve: (result: unknown) => void) => {
      if (typeof act === "function") {
        act();
        return resolve({ data: null, error: null });
      }
      const matches = (row: Row) => tests.every((test) => test(row));
      let data = all().filter(matches);
      if (act === "delete") tables[name] = all().filter((row) => !matches(row));
      if (order) {
        const { column, ascending } = order;
        data = [...data].sort(
          (a, b) =>
            String(a[column]).localeCompare(String(b[column])) *
            (ascending ? 1 : -1),
        );
      }
      resolve({ data: data.slice(0, limit), error: null });
    },
  };
  return api;
}

const pointsOf = (user: string) =>
  (tables.point_events ?? [])
    .filter((row) => row.user_id === user)
    .reduce((sum, row) => sum + (row.points as number), 0);

const db = {
  from: query,
  rpc: async (_name: string, { p_user }: { p_user: string }) => ({
    data: pointsOf(p_user),
    error: null,
  }),
} as unknown as SupabaseClient;

const check = (extra: Partial<Parameters<typeof awardCheck>[1]> = {}) =>
  awardCheck(db, {
    userId: ME,
    source: { verification_id: "v-new" },
    treeId: "tree",
    tree: TREE,
    phone: { ...TREE, accuracy: 5 },
    species: "Ficus microcarpa",
    rare: false,
    ...extra,
  });

const claim = (
  userId: string,
  source: string,
  extra: Partial<Parameters<typeof awardClaim>[1]> = {},
) =>
  awardClaim(db, {
    userId,
    source: { report_id: source },
    kind: "new_tree",
    treeId: null,
    at: TREE,
    phone: TREE,
    ...extra,
  });

beforeEach(() => {
  tables = {};
  nextId = 0;
  // The surprise box stays closed.
  vi.spyOn(Math, "random").mockReturnValue(0.9);
});

describe("awardCheck", () => {
  it("gives every bonus to a first check of the day in a new area", async () => {
    const award = await check();
    expect(award?.parts.map((part) => part.key)).toEqual([
      "check",
      "first",
      "species",
      "remote",
      "daily",
    ]);
    expect(award).toMatchObject({ points: 55, total: 55, blocked: null });
  });

  it("does not count the row just saved as an earlier check", async () => {
    tables.tree_verifications = [
      {
        id: "v-new",
        user_id: ME,
        tree_id: "tree",
        species: "Ficus microcarpa",
        answer: "same",
        created_at: ago(0),
        ...TREE,
      },
    ];
    expect((await check())?.points).toBe(55);
  });

  it("is worth 3 when somebody checked the tree lately", async () => {
    tables.tree_verifications = [
      {
        id: "v1",
        user_id: OTHER,
        tree_id: "tree",
        species: "Ficus microcarpa",
        answer: "same",
        created_at: ago(40),
        ...TREE,
      },
      {
        id: "v2",
        user_id: ME,
        tree_id: "another",
        species: "Ficus microcarpa",
        answer: "same",
        created_at: ago(3),
        ...TREE,
      },
    ];
    tables.point_events = [
      { user_id: ME, kind: "check", points: 10, created_at: ago(0) },
    ];
    expect(await check()).toMatchObject({
      points: 3,
      parts: [{ key: "recheck", points: 3 }],
    });
  });

  it("counts a tree nobody checked for a year as remote", async () => {
    tables.tree_verifications = [
      {
        id: "v1",
        user_id: OTHER,
        tree_id: "tree",
        species: "Ficus microcarpa",
        answer: "same",
        created_at: ago(400),
        ...TREE,
      },
    ];
    const keys = (await check())?.parts.map((part) => part.key);
    expect(keys).toContain("remote");
    expect(keys).not.toContain("first");
  });

  it("gives nothing for the same tree twice in a month", async () => {
    await check();
    const again = await check({ source: { verification_id: "v-2" } });
    expect(again).toMatchObject({ points: 0, blocked: "again", total: 55 });
  });

  it("gives nothing away from the tree, or with no location", async () => {
    const far = { lat: TREE.lat + 0.001, lng: TREE.lng, accuracy: 5 };
    expect((await check({ phone: far }))?.blocked).toBe("too_far");
    expect((await check({ phone: null }))?.blocked).toBe("no_location");
    expect(pointsOf(ME)).toBe(0);
  });

  it("answers null, not an error, when points cannot be given", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = {
      from: () => {
        throw new Error("no table");
      },
    } as unknown as SupabaseClient;
    await expect(
      awardCheck(broken, {
        userId: ME,
        source: { verification_id: "v" },
        treeId: "tree",
        tree: TREE,
        phone: TREE,
        species: null,
        rare: false,
      }),
    ).resolves.toBeNull();
  });
});

describe("awayFrom", () => {
  it("allows for the phone's error, up to a point", () => {
    const at40 = { lat: TREE.lat + 40 / 111_195, lng: TREE.lng };
    expect(awayFrom(TREE, { ...at40, accuracy: 3 })).toBe("too_far");
    expect(awayFrom(TREE, { ...at40, accuracy: 15 })).toBeNull();
    const at60 = { lat: TREE.lat + 60 / 111_195, lng: TREE.lng };
    expect(awayFrom(TREE, { ...at60, accuracy: 500 })).toBe("too_far");
  });
});

describe("awardClaim", () => {
  it("gives 25 for a new tree, and 50 more when somebody confirms", async () => {
    expect(await claim(ME, "r1")).toMatchObject({ points: 25, later: 50 });
    expect(await claim(OTHER, "r2")).toMatchObject({ points: 25, later: 0 });
    expect(pointsOf(ME)).toBe(75);
    // A third person does not confirm it a second time.
    await claim("third", "r3");
    expect(pointsOf(ME)).toBe(75);
  });

  it("cannot be confirmed by the same person", async () => {
    await claim(ME, "r1");
    expect((await claim(ME, "r2"))?.blocked).toBe("again");
    expect(pointsOf(ME)).toBe(25);
  });

  it("takes back 'no tree here' once somebody photographs the tree", async () => {
    await claim(OTHER, "r1", { kind: "no_tree", treeId: "tree" });
    expect(pointsOf(OTHER)).toBe(5);
    await check();
    expect(pointsOf(OTHER)).toBe(0);
  });

  it("keeps it when two people saw no tree", async () => {
    await claim(OTHER, "r1", { kind: "no_tree", treeId: "tree" });
    await claim("third", "r2", { kind: "no_tree", treeId: "tree" });
    await check();
    expect(pointsOf(OTHER)).toBe(15);
  });
});

describe("settleContribution", () => {
  const photographed = () =>
    claim(ME, "", { source: { contribution_id: "c1" } });

  it("gives the rest when a reviewer approves, once", async () => {
    await photographed();
    await settleContribution(db, "c1", "approved");
    await settleContribution(db, "c1", "approved");
    expect(pointsOf(ME)).toBe(75);
  });

  it("takes everything back when a reviewer rejects", async () => {
    await photographed();
    await claim(OTHER, "r2");
    expect(pointsOf(ME)).toBe(75);
    await settleContribution(db, "c1", "rejected");
    expect(pointsOf(ME)).toBe(0);
    expect(tables.point_losses).toMatchObject([
      { user_id: ME, points: 75, reason: "not_approved" },
    ]);
  });
});

describe("openClaims", () => {
  it("is a report nobody confirmed yet, and not one already confirmed", async () => {
    await claim(ME, "r1");
    expect((await openClaims(db, ME, new Set())).size).toBe(1);
    await claim(OTHER, "r2");
    expect((await openClaims(db, ME, new Set())).size).toBe(0);
  });
});

describe("awardWalk", () => {
  const walk = (walkId: string, distanceM: number) =>
    awardWalk(db, { userId: ME, walkId, distanceM, startedAt: ago(0.05) });

  it("gives 20 for a real walk, and one for walks at the same time", async () => {
    expect((await walk("w0", 40))?.points).toBe(0);
    expect((await walk("w1", 900))?.points).toBe(20);
    expect((await walk("w2", 900))?.points).toBe(0);
  });
});
