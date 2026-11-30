import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../env";
import { appleAppSite } from "./appleAppSite";

const app = new Hono<AppEnv>().route(
  "/.well-known/apple-app-site-association",
  appleAppSite,
);

describe("apple-app-site-association", () => {
  it("names the phone app for passkeys and the email link", async () => {
    const response = await app.request(
      "/.well-known/apple-app-site-association",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = (await response.json()) as {
      webcredentials: { apps: string[] };
      applinks: { details: { appIDs: string[] }[] };
    };
    expect(body.webcredentials.apps).toEqual([
      "3W55472NF6.il.org.greenpath.app",
    ]);
    expect(body.applinks.details[0].appIDs).toEqual(body.webcredentials.apps);
  });
});
