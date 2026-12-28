import { Hono, type Context } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { sameSecret } from "../lib/secrets";
import {
  loadVerifiedTrees,
  type VerifiedTreesGeoJson,
} from "../lib/verifiedTrees";

/*
 * GET /api/hasadna/trees - what GreenPath found that the national data does
 * not have, as GeoJSON, for הסדנא's own programs: trees it lacks ("new") and
 * trees whose species people told ("identified"). No login; the caller sends
 * the key made for them (HASADNA_API_KEY) as a bearer token. It opens only
 * this file, and nothing in it says who checked a tree
 * (lib/verifiedTrees.ts).
 *
 *     curl "https://<your app>/api/hasadna/trees?since=2026-12-01" \
 *       -H "Authorization: Bearer $HASADNA_API_KEY"
 */

const querySchema = z.object({
  finding: z.enum(["new", "identified", "all"]).optional(),
  since: z.iso.date().optional(),
});

export function createHasadnaRoutes(
  load: (c: Context<AppEnv>) => Promise<VerifiedTreesGeoJson> = (c) =>
    loadVerifiedTrees(c.env),
) {
  return new Hono<AppEnv>()
    .use(async (c, next) => {
      const key = c.env.HASADNA_API_KEY?.trim();
      if (!key) {
        return fail(
          c,
          503,
          "not_configured",
          "This is off: HASADNA_API_KEY is not set.",
        );
      }
      const header = c.req.header("Authorization") ?? "";
      if (!(await sameSecret(header, `Bearer ${key}`))) {
        return fail(c, 401, "unauthorized", "This needs the Hasadna's key.");
      }
      await next();
    })
    .get("/trees", validate("query", querySchema), async (c) => {
      const { finding, since } = c.req.valid("query");
      const trees = await load(c);
      const features = trees.features.filter(
        ({ properties: tree }) =>
          (finding === "all" ||
            (finding
              ? tree.finding === finding
              : tree.finding !== "confirmed")) &&
          (!since || tree["last-checked"] >= since),
      );
      c.header("Cache-Control", "no-store");
      c.header("Content-Type", "application/geo+json; charset=utf-8");
      return c.body(JSON.stringify({ ...trees, features }));
    });
}

export const hasadna = createHasadnaRoutes();
