import { whereResponseSchema } from "@shared/schemas/where";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../env";
import { where } from "./where";

const app = new Hono<AppEnv>().route("/api/where", where);

/** A request as Cloudflare would hand it over, with `cf` set. */
async function ask(cf?: Record<string, string>) {
  const request = new Request("http://localhost/api/where");
  if (cf) Object.defineProperty(request, "cf", { value: cf });
  const res = await app.fetch(request);
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  return whereResponseSchema.parse(await res.json());
}

describe("GET /api/where", () => {
  it("reads Cloudflare's guess for a request from Israel", async () => {
    expect(
      await ask({
        latitude: "32.0684",
        longitude: "34.8248",
        city: "Ramat Gan",
      }),
    ).toEqual({ point: { lat: 32.0684, lng: 34.8248 }, city: "Ramat Gan" });
  });

  it("has no point outside Israel", async () => {
    expect(
      await ask({ latitude: "51.5", longitude: "-0.12", city: "London" }),
    ).toEqual({ point: null, city: null });
  });

  it("has no point without a guess, as in local development", async () => {
    expect(await ask()).toEqual({ point: null, city: null });
  });
});
