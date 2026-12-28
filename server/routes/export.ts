import { Hono, type Context } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";
import { dayInIsrael } from "../lib/treeExport";
import {
  loadVerifiedTrees,
  type VerifiedTreesGeoJson,
} from "../lib/verifiedTrees";
import { supabaseReviewStore } from "./review";

/*
 * GET /api/export/verified-trees - every verified tree as a GeoJSON file
 * (lib/verifiedTrees.ts). Behind requireAuth, and only for the Hasadna's
 * team: people in public.reviewers with can_grant. The button is in the
 * settings, which only they see.
 */

export type ExportDeps = {
  isTeam(c: Context<AppEnv>, userId: string): Promise<boolean>;
  load(c: Context<AppEnv>): Promise<VerifiedTreesGeoJson>;
};

const real: ExportDeps = {
  isTeam: async (c, userId) =>
    (await supabaseReviewStore(createAdminClient(c.env)).access(userId))
      .granter,
  load: (c) => loadVerifiedTrees(c.env),
};

export function createExportRoutes(deps: ExportDeps = real) {
  return new Hono<AppEnv>().get("/verified-trees", async (c) => {
    if (!(await deps.isTeam(c, c.get("user").id))) {
      return fail(
        c,
        403,
        "not_granter",
        "Only the Hasadna's team can download this.",
      );
    }
    const body = JSON.stringify(await deps.load(c));
    const day = dayInIsrael(new Date().toISOString());
    c.header("Cache-Control", "no-store");
    c.header("Content-Type", "application/geo+json; charset=utf-8");
    c.header(
      "Content-Disposition",
      `attachment; filename="greenpath-verified-trees-${day}.geojson"`,
    );
    return c.body(body);
  });
}

export const exportRoutes = createExportRoutes();
