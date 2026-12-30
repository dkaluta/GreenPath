import type { ClassLevelUp } from "@shared/schemas/classLevelUp";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";
import { requireAuth } from "../middleware/auth";
import { supabaseReviewStore } from "./review";

/*
 * Demo mode's one command (docs/08-tree-contributions.markdown): a level-up
 * on the screen of everyone in the class, that is, of everyone who has demo
 * mode on, with an account or without.
 *
 *   GET  /api/demo/level-up  the last one sent; public, asked every few seconds
 *   POST /api/demo/level-up  send one; reviewers only (public.reviewers)
 *
 * It is only a screen: nobody's points or trees change. Needs the
 * CLASS_LEVEL_UPS Durable Object (wrangler.jsonc).
 */

export type DemoDeps = {
  auth: MiddlewareHandler<AppEnv>;
  isAdmin(c: Context<AppEnv>, userId: string): Promise<boolean>;
};

const real: DemoDeps = {
  auth: requireAuth,
  isAdmin: async (c, userId) =>
    (await supabaseReviewStore(createAdminClient(c.env)).access(userId))
      .reviewer,
};

/** The one object they are all kept in. */
function everyone(c: Context<AppEnv>) {
  const namespace = c.env.CLASS_LEVEL_UPS;
  return namespace?.get(namespace.idFromName("class"));
}

export function createDemoRoutes(deps: DemoDeps = real) {
  return new Hono<AppEnv>()
    .get("/level-up", async (c) => {
      c.header("Cache-Control", "no-store");
      const body: ClassLevelUp = (await everyone(c)?.last()) ?? {
        id: null,
        age_ms: 0,
      };
      return c.json(body);
    })
    .post("/level-up", deps.auth, async (c) => {
      if (!(await deps.isAdmin(c, c.get("user").id)))
        return fail(c, 403, "not_reviewer", "Only reviewers can send this.");
      const class_ = everyone(c);
      if (!class_)
        return fail(c, 503, "unavailable", "The class is not set up.");
      const body: ClassLevelUp = await class_.send();
      return c.json(body, 201);
    });
}

export const demo = createDemoRoutes();
