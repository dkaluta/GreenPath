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

const approvedReports = vi.fn<(...args: unknown[]) => Promise<object[]>>(
  async () => [{ "meta-tree-id": "8G4P3QMF+MV8Q" }],
);

vi.mock("../lib/treeExport", async (actual) => ({
  ...(await actual<typeof import("../lib/treeExport")>()),
  approvedReports: (...args: unknown[]) => approvedReports(...args),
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

beforeEach(() => {
  recognizeUnfinished.mockClear();
  approvedReports.mockClear();
});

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

describe("GET /api/maintenance/export", () => {
  const get = (auth?: string, query = "") =>
    app.request(
      `/api/maintenance/export${query}`,
      { headers: auth ? { Authorization: auth } : {} },
      { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: KEY },
    );

  it("needs the server's key", async () => {
    expect((await get()).status).toBe(401);
    expect((await get("Bearer wrong")).status).toBe(401);
    expect(approvedReports).not.toHaveBeenCalled();
  });

  it("sends a CSV by default", async () => {
    const res = await get(`Bearer ${KEY}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/csv");
    expect(res.headers.get("Content-Disposition")).toMatch(
      /greenpath-tree-reports-\d{4}-\d{2}-\d{2}\.csv/,
    );
    expect(await res.text()).toContain("8G4P3QMF+MV8Q");
  });

  it("sends GeoJSON, from a date on", async () => {
    const res = await get(`Bearer ${KEY}`, "?format=geojson&since=2026-12-01");
    expect(res.headers.get("Content-Type")).toContain("geo+json");
    expect(((await res.json()) as { type: string }).type).toBe(
      "FeatureCollection",
    );
    expect(approvedReports).toHaveBeenCalledWith(expect.anything(), {
      since: "2026-12-01",
      origin: "http://localhost",
    });
  });

  it("refuses a date it cannot read", async () => {
    expect((await get(`Bearer ${KEY}`, "?since=last-week")).status).toBe(400);
  });
});
