import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../env";
import {
  providerFor,
  type PasskeyAaguid,
  type PasskeyStore,
} from "../lib/passkeyProviders";
import { createPasskeyRoutes } from "./passkeys";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const KEY_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const KEY_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const APPLE = "fbfc3007-154e-4ecc-8c0b-6e020557d7bd";
const ONE_PASSWORD = "bada5566-a7aa-401f-bd96-45619a55120d";
const ZERO = "00000000-0000-0000-0000-000000000000";
const UNKNOWN = "12345678-1234-4234-8234-123456789abc";

/** public.passkey_providers in memory, keyed by person and passkey. */
function memoryStore() {
  const rows = new Map<string, Map<string, string>>();
  const mine = (userId: string) => {
    if (!rows.has(userId)) rows.set(userId, new Map());
    return rows.get(userId)!;
  };
  const store: PasskeyStore & { rows: typeof rows } = {
    rows,
    async list(userId) {
      return [...mine(userId)].map(([passkeyId, aaguid]): PasskeyAaguid => ({
        passkeyId,
        aaguid,
      }));
    },
    async save(userId, { passkeyId, aaguid }) {
      mine(userId).set(passkeyId, aaguid);
    },
    async remove(userId, passkeyId) {
      mine(userId).delete(passkeyId);
    },
  };
  return store;
}

function appFor(store: PasskeyStore, userId: string) {
  const fakeAuth = createMiddleware<AppEnv>(async (c, next) => {
    c.set("user", { id: userId });
    await next();
  });
  return new Hono<AppEnv>().use("*", fakeAuth).route(
    "/api/passkeys",
    createPasskeyRoutes(() => store),
  );
}

const save = (app: Hono<AppEnv>, id: string, aaguid: unknown) =>
  app.request(`/api/passkeys/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ aaguid }),
  });

describe("providerFor", () => {
  it("names the well-known providers, with icons", () => {
    expect(providerFor(APPLE)?.name).toBe("Apple Passwords");
    expect(providerFor(ONE_PASSWORD)?.name).toBe("1Password");
    expect(providerFor(APPLE.toUpperCase())?.name).toBe("Apple Passwords");
    expect(providerFor(ONE_PASSWORD)?.iconLight).toMatch(
      /^data:image\/svg\+xml;base64,/,
    );
  });

  it("knows nothing of an all-zero or unlisted AAGUID", () => {
    expect(providerFor(ZERO)).toBeNull();
    expect(providerFor(UNKNOWN)).toBeNull();
    expect(providerFor("constructor")).toBeNull();
  });
});

describe("/api/passkeys", () => {
  it("keeps the AAGUID and gives back the provider", async () => {
    const app = appFor(memoryStore(), ALICE);
    expect((await save(app, KEY_1, APPLE.toUpperCase())).status).toBe(204);
    expect((await save(app, KEY_2, UNKNOWN)).status).toBe(204);

    const list = await (await app.request("/api/passkeys")).json();
    expect(list).toEqual([
      {
        passkeyId: KEY_1,
        provider: expect.objectContaining({ name: "Apple Passwords" }),
      },
      { passkeyId: KEY_2, provider: null },
    ]);
  });

  it("keeps each person's apart", async () => {
    const store = memoryStore();
    await save(appFor(store, ALICE), KEY_1, APPLE);
    // Bob writing the same passkey id touches only his own row.
    await save(appFor(store, BOB), KEY_1, ONE_PASSWORD);

    const alice = (await (
      await appFor(store, ALICE).request("/api/passkeys")
    ).json()) as { provider: { name: string } }[];
    expect(alice[0].provider.name).toBe("Apple Passwords");
    await appFor(store, BOB).request(`/api/passkeys/${KEY_1}`, {
      method: "DELETE",
    });
    expect(store.rows.get(ALICE)?.get(KEY_1)).toBe(APPLE);
  });

  it("forgets a removed passkey", async () => {
    const store = memoryStore();
    const app = appFor(store, ALICE);
    await save(app, KEY_1, APPLE);
    const response = await app.request(`/api/passkeys/${KEY_1}`, {
      method: "DELETE",
    });
    expect(response.status).toBe(204);
    expect(await (await app.request("/api/passkeys")).json()).toEqual([]);
  });

  it("refuses what is not a UUID", async () => {
    const app = appFor(memoryStore(), ALICE);
    expect((await save(app, "not-a-uuid", APPLE)).status).toBe(400);
    expect((await save(app, KEY_1, "apple")).status).toBe(400);
    expect((await save(app, KEY_1, undefined)).status).toBe(400);
    const remove = await app.request("/api/passkeys/x", { method: "DELETE" });
    expect(remove.status).toBe(400);
  });
});
