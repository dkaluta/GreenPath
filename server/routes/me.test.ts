import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  usernameSchema,
  type Address,
  type Profile,
} from "@shared/schemas/profile";
import type { AppEnv } from "../env";
import {
  FREE_AFTER_MS,
  getOrCreateProfile,
  MAX_ATTEMPTS,
  rerollUsername,
  UsernameExhaustedError,
  type ProfileStore,
} from "../lib/profiles";
import { createMeRoutes } from "./me";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

/** A profiles table in memory, with the same unique-username rule. */
function memoryStore(initial: Profile[] = []) {
  const rows = new Map(initial.map((p) => [p.id, p.username]));
  const addresses = new Map<string, Address>();
  const taken = (username: string, except?: string) =>
    [...rows].some(([id, name]) => name === username && id !== except);

  const temporary = new Map<string, boolean>();
  const seenAt = new Map<string, number>();

  const store: ProfileStore & {
    rows: typeof rows;
    addresses: typeof addresses;
    temporary: typeof temporary;
    seenAt: typeof seenAt;
  } = {
    rows,
    addresses,
    temporary,
    seenAt,
    async find(id) {
      const username = rows.get(id);
      return username
        ? { id, username, address: addresses.get(id) ?? null }
        : null;
    },
    async insert(id, username) {
      if (rows.has(id) || taken(username)) return "taken";
      rows.set(id, username);
      return "saved";
    },
    async updateUsername(id, username) {
      if (taken(username, id)) return "taken";
      rows.set(id, username);
      return "saved";
    },
    async updateAddress(id, address) {
      addresses.set(id, address);
    },
    async touch(id, isTemporary) {
      temporary.set(id, isTemporary);
      seenAt.set(id, Date.now());
    },
    async staleHolder(username, before) {
      const holder = [...rows].find(([, name]) => name === username)?.[0];
      if (!holder || !temporary.get(holder)) return null;
      return (seenAt.get(holder) ?? Date.now()) < before.getTime()
        ? holder
        : null;
    },
  };
  return store;
}

/** Returns the given names in order, then repeats the last one. */
function sequence(...names: string[]) {
  let i = 0;
  return () => names[Math.min(i++, names.length - 1)];
}

describe("getOrCreateProfile", () => {
  it("returns the existing profile without making a new one", async () => {
    const store = memoryStore([{ id: ALICE, username: "calm shady olive" }]);
    const profile = await getOrCreateProfile(store, ALICE, () => {
      throw new Error("should not generate");
    });
    expect(profile).toEqual({
      id: ALICE,
      username: "calm shady olive",
      address: null,
    });
  });

  it("creates a profile with a generated, valid username", async () => {
    const store = memoryStore();
    const profile = await getOrCreateProfile(store, ALICE);
    expect(profile.id).toBe(ALICE);
    expect(usernameSchema.safeParse(profile.username).success).toBe(true);
    expect(store.rows.get(ALICE)).toBe(profile.username);
  });

  it("picks again when the username is taken", async () => {
    const store = memoryStore([{ id: BOB, username: "calm shady olive" }]);
    const profile = await getOrCreateProfile(
      store,
      ALICE,
      sequence("calm shady olive", "kind leafy fig"),
    );
    expect(profile.username).toBe("kind leafy fig");
  });

  it("uses the row a parallel request just created", async () => {
    const store = memoryStore();
    // Another request wins the race between our find() and insert().
    const realInsert = store.insert;
    store.insert = async (id, username) => {
      store.rows.set(id, "brave misty owl");
      return realInsert(id, username);
    };
    const profile = await getOrCreateProfile(store, ALICE);
    expect(profile.username).toBe("brave misty owl");
  });

  it("gives up after too many clashes", async () => {
    const store = memoryStore([{ id: BOB, username: "calm shady olive" }]);
    await expect(
      getOrCreateProfile(store, ALICE, () => "calm shady olive"),
    ).rejects.toBeInstanceOf(UsernameExhaustedError);
  });
});

describe("names of temporary accounts", () => {
  const LONG_AGO = Date.now() - FREE_AFTER_MS - 1000;

  it("gives a stale temporary account's name away, and it a new one", async () => {
    const store = memoryStore([{ id: BOB, username: "calm shady olive" }]);
    store.temporary.set(BOB, true);
    store.seenAt.set(BOB, LONG_AGO);
    const profile = await getOrCreateProfile(
      store,
      ALICE,
      sequence("calm shady olive", "kind leafy fig"),
    );
    expect(profile.username).toBe("calm shady olive");
    expect(store.rows.get(BOB)).toBe("kind leafy fig");
  });

  it("keeps the name of a temporary account seen lately", async () => {
    const store = memoryStore([{ id: BOB, username: "calm shady olive" }]);
    store.temporary.set(BOB, true);
    store.seenAt.set(BOB, Date.now());
    const profile = await getOrCreateProfile(
      store,
      ALICE,
      sequence("calm shady olive", "kind leafy fig"),
    );
    expect(profile.username).toBe("kind leafy fig");
    expect(store.rows.get(BOB)).toBe("calm shady olive");
  });

  it("never gives away a saved account's name", async () => {
    const store = memoryStore([{ id: BOB, username: "calm shady olive" }]);
    store.temporary.set(BOB, false);
    store.seenAt.set(BOB, LONG_AGO);
    const profile = await getOrCreateProfile(
      store,
      ALICE,
      sequence("calm shady olive", "kind leafy fig"),
    );
    expect(profile.username).toBe("kind leafy fig");
    expect(store.rows.get(BOB)).toBe("calm shady olive");
  });
});

describe("rerollUsername", () => {
  it("changes to a different username", async () => {
    const store = memoryStore([{ id: ALICE, username: "calm shady olive" }]);
    const profile = await rerollUsername(
      store,
      ALICE,
      sequence("calm shady olive", "kind leafy fig"),
    );
    expect(profile.username).toBe("kind leafy fig");
    expect(store.rows.get(ALICE)).toBe("kind leafy fig");
  });

  it("skips usernames that someone else has", async () => {
    const store = memoryStore([
      { id: ALICE, username: "calm shady olive" },
      { id: BOB, username: "kind leafy fig" },
    ]);
    const profile = await rerollUsername(
      store,
      ALICE,
      sequence("kind leafy fig", "merry dewy owl"),
    );
    expect(profile.username).toBe("merry dewy owl");
    expect(store.rows.get(BOB)).toBe("kind leafy fig");
  });

  it("gives up after MAX_ATTEMPTS without changing anything", async () => {
    const store = memoryStore([{ id: ALICE, username: "calm shady olive" }]);
    let calls = 0;
    await expect(
      rerollUsername(store, ALICE, () => {
        calls++;
        return "calm shady olive";
      }),
    ).rejects.toBeInstanceOf(UsernameExhaustedError);
    expect(calls).toBe(MAX_ATTEMPTS);
    expect(store.rows.get(ALICE)).toBe("calm shady olive");
  });
});

describe("/api/me routes", () => {
  function makeApp(store: ProfileStore, userId = ALICE) {
    // Stands in for requireAuth, which has its own tests.
    const fakeAuth = createMiddleware<AppEnv>(async (c, next) => {
      c.set("user", { id: userId });
      await next();
    });
    return new Hono<AppEnv>().use("*", fakeAuth).route(
      "/api/me",
      createMeRoutes(() => store),
    );
  }

  it("GET returns only id, username and address, creating the profile", async () => {
    const store = memoryStore();
    const response = await makeApp(store).request("/api/me");
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["address", "id", "username"]);
    expect(body.address).toBeNull();
    expect(body.id).toBe(ALICE);
    expect(store.rows.get(ALICE)).toBe(body.username);
  });

  it("GET returns the same username every time", async () => {
    const app = makeApp(memoryStore());
    const first = await (await app.request("/api/me")).json();
    const second = await (await app.request("/api/me")).json();
    expect(second).toEqual(first);
  });

  it("POST /username/reroll returns a new username", async () => {
    const store = memoryStore([{ id: ALICE, username: "calm shady olive" }]);
    const response = await makeApp(store).request("/api/me/username/reroll", {
      method: "POST",
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as Profile;
    expect(Object.keys(body).sort()).toEqual(["address", "id", "username"]);
    expect(body.username).not.toBe("calm shady olive");
    expect(usernameSchema.safeParse(body.username).success).toBe(true);
    expect(store.rows.get(ALICE)).toBe(body.username);
  });

  it("reroll only touches the signed-in person's profile", async () => {
    const store = memoryStore([
      { id: ALICE, username: "calm shady olive" },
      { id: BOB, username: "kind leafy fig" },
    ]);
    await makeApp(store, BOB).request("/api/me/username/reroll", {
      method: "POST",
    });
    expect(store.rows.get(ALICE)).toBe("calm shady olive");
    expect(store.rows.get(BOB)).not.toBe("kind leafy fig");
  });

  it("PATCH saves the address for the signed-in person only", async () => {
    const store = memoryStore([
      { id: ALICE, username: "calm shady olive" },
      { id: BOB, username: "kind leafy fig" },
    ]);
    const response = await makeApp(store).request("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: "feminine" }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: ALICE,
      username: "calm shady olive",
      address: "feminine",
    });
    expect(store.addresses.get(ALICE)).toBe("feminine");
    expect(store.addresses.has(BOB)).toBe(false);
  });

  it("PATCH refuses anything but the three forms", async () => {
    const store = memoryStore([{ id: ALICE, username: "calm shady olive" }]);
    for (const body of ['{"address":"neutral"}', "{}", "not json"]) {
      const response = await makeApp(store).request("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
      });
      expect(response.status).toBe(400);
    }
    expect(store.addresses.size).toBe(0);
  });

  it("GET with reroll is not allowed", async () => {
    const response = await makeApp(memoryStore()).request(
      "/api/me/username/reroll",
    );
    expect(response.status).toBe(404);
  });
});

describe("POST /api/me/merge", () => {
  const SUPABASE_URL = "https://merge-project.supabase.co";
  let privateKey: CryptoKey;
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    const keys = await generateKeyPair("ES256", { extractable: true });
    privateKey = keys.privateKey;
    const jwk = {
      ...(await exportJWK(keys.publicKey)),
      kid: "k",
      alg: "ES256",
    };
    globalThis.fetch = (async () =>
      Response.json({ keys: [jwk] })) as typeof fetch;
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  const tokenOf = (id: string, anonymous = true, expires = "1h") =>
    new SignJWT({ is_anonymous: anonymous })
      .setProtectedHeader({ alg: "ES256", kid: "k" })
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setSubject(id)
      .setIssuedAt()
      .setExpirationTime(expires)
      .sign(privateKey);

  /** ALICE asks; BOB is the temporary account unless `saved`. */
  function setUp({ temporary = false, saved = false } = {}) {
    const merges: [string, string][] = [];
    const profiles = memoryStore();
    const app = new Hono<AppEnv>();
    app.use(
      createMiddleware<AppEnv>(async (c, next) => {
        c.set("user", { id: ALICE, temporary });
        await next();
      }),
    );
    app.route(
      "/",
      createMeRoutes(
        () => profiles,
        () => ({
          isTemporary: async (id) => id === BOB && !saved,
          merge: async (from, to) => void merges.push([from, to]),
        }),
      ),
    );
    const ask = (token: unknown) =>
      app.request(
        "/merge",
        { method: "POST", body: JSON.stringify({ token }) },
        { SUPABASE_URL, SUPABASE_SECRET_KEY: "" },
      );
    return { ask, merges, profiles };
  }

  it("moves a temporary account's things to the caller", async () => {
    const { ask, merges, profiles } = setUp();
    const response = await ask(await tokenOf(BOB));
    expect(await response.json()).toEqual({ merged: true });
    expect(merges).toEqual([[BOB, ALICE]]);
    // The caller has a profile to move them to, even right after signing up.
    expect(profiles.rows.has(ALICE)).toBe(true);
  });

  it("takes a token that ran out lately, but not long ago", async () => {
    const { ask, merges } = setUp();
    expect((await ask(await tokenOf(BOB, true, "-2 days"))).status).toBe(200);
    expect((await ask(await tokenOf(BOB, true, "-8 days"))).status).toBe(400);
    expect(merges).toHaveLength(1);
  });

  it("never takes a saved account apart", async () => {
    const byToken = setUp();
    expect((await byToken.ask(await tokenOf(BOB, false))).status).toBe(400);
    // Saved with an email since the token was made.
    const since = setUp({ saved: true });
    const response = await since.ask(await tokenOf(BOB));
    expect(await response.json()).toEqual({ merged: false });
    expect([...byToken.merges, ...since.merges]).toEqual([]);
  });

  it("refuses a forged token, none, and a temporary caller", async () => {
    const { ask, merges } = setUp();
    const { privateKey: other } = await generateKeyPair("ES256");
    const forged = await new SignJWT({ is_anonymous: true })
      .setProtectedHeader({ alg: "ES256", kid: "k" })
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setSubject(BOB)
      .setExpirationTime("1h")
      .sign(other);
    expect((await ask(forged)).status).toBe(400);
    expect((await ask(undefined)).status).toBe(400);
    const temporary = setUp({ temporary: true });
    expect((await temporary.ask(await tokenOf(BOB))).status).toBe(409);
    expect([...merges, ...temporary.merges]).toEqual([]);
  });

  it("does nothing for the caller's own token", async () => {
    const { ask, merges } = setUp();
    const response = await ask(await tokenOf(ALICE));
    expect(await response.json()).toEqual({ merged: false });
    expect(merges).toEqual([]);
  });
});
