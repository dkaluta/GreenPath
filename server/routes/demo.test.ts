import { describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { createDemoRoutes } from "./demo";

/* Anyone may ask for the last level-up; only a reviewer may send one. */

function app({ user = "u1" as string | null, admin = true } = {}) {
  const send = vi.fn(async () => ({ id: "new", age_ms: 0 }));
  const last = vi.fn(async () => ({ id: "old", age_ms: 5000 }));
  const env = {
    CLASS_LEVEL_UPS: {
      idFromName: (n: string) => n,
      get: () => ({ send, last }),
    },
  } as unknown as AppEnv["Bindings"];
  const routes = createDemoRoutes({
    auth: async (c, next) => {
      if (!user) return fail(c, 401, "unauthorized", "Sign in.");
      c.set("user", { id: user });
      await next();
    },
    isAdmin: async () => admin,
  });
  return {
    send,
    get: (bindings = env) => routes.request("/level-up", {}, bindings),
    post: (bindings = env) =>
      routes.request("/level-up", { method: "POST" }, bindings),
  };
}

const NONE = {} as AppEnv["Bindings"];

describe("/api/demo/level-up", () => {
  it("tells anyone the last one, signed in or not, and is never cached", async () => {
    const res = await app({ user: null }).get();
    expect(await res.json()).toEqual({ id: "old", age_ms: 5000 });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("is sent by a reviewer", async () => {
    const { post, send } = app();
    const res = await post();
    expect(res.status).toBe(201);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("is sent by nobody else", async () => {
    const other = app({ admin: false });
    expect((await other.post()).status).toBe(403);
    expect(other.send).not.toHaveBeenCalled();
    const signedOut = app({ user: null });
    expect((await signedOut.post()).status).toBe(401);
    expect(signedOut.send).not.toHaveBeenCalled();
  });

  it("does without the Durable Object", async () => {
    expect(await (await app().get(NONE)).json()).toEqual({
      id: null,
      age_ms: 0,
    });
    expect((await app().post(NONE)).status).toBe(503);
  });
});
