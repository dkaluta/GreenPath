import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { maintenance } from "./maintenance";

/*
 * The maintenance route: only the server's key gets in, it refuses when
 * recognition is off, and otherwise re-runs the unfinished reports.
 */

const recognizeUnfinished = vi.fn(async () => ({ ids: ["c1", "c2"] }));

vi.mock("../lib/treeRecognition", () => ({
  recognizerFor: (env: { ANTHROPIC_API_KEY?: string }) =>
    env.ANTHROPIC_API_KEY ? { name: "test-model" } : null,
  recognizeUnfinished: (...args: unknown[]) =>
    (recognizeUnfinished as (...a: unknown[]) => unknown)(...args),
}));

const app = new Hono<AppEnv>().route("/api/maintenance", maintenance);
const KEY = "sb_secret_test";

function post(env: Record<string, string>, auth?: string, query = "") {
  return app.request(
    `/api/maintenance/recognize${query}`,
    { method: "POST", headers: auth ? { Authorization: auth } : {} },
    { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: KEY, ...env },
  );
}

beforeEach(() => recognizeUnfinished.mockClear());

describe("POST /api/maintenance/recognize", () => {
  it("needs the server's key", async () => {
    expect((await post({ ANTHROPIC_API_KEY: "k" })).status).toBe(401);
    expect(
      (await post({ ANTHROPIC_API_KEY: "k" }, "Bearer wrong")).status,
    ).toBe(401);
    expect(recognizeUnfinished).not.toHaveBeenCalled();
  });

  it("says so when recognition is off", async () => {
    const res = await post({}, `Bearer ${KEY}`);
    expect(res.status).toBe(503);
    expect(recognizeUnfinished).not.toHaveBeenCalled();
  });

  it("re-runs the unfinished reports", async () => {
    const res = await post(
      { ANTHROPIC_API_KEY: "k" },
      `Bearer ${KEY}`,
      "?limit=2",
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ tried: 2, ids: ["c1", "c2"] });
    expect(recognizeUnfinished).toHaveBeenCalledWith(
      expect.anything(),
      { name: "test-model" },
      { limit: 2 },
    );
  });
});
