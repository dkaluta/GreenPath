import {
  AREA_RADIUS_M,
  areaChallengeQuerySchema,
} from "@shared/schemas/areaChallenge";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { areaChallenges, type AreaCheck } from "../lib/areaChallenges";
import { createAdminClient } from "../lib/supabase";
import { findTrees } from "./trees";

/*
 * GET /api/challenges/area?lat=&lng=: for a part of town that is already
 * mapped, the challenges that give a reason to walk it again, with the
 * logged-in person's progress this month (server/lib/areaChallenges.ts).
 */

/** Tree ids per query, to keep the request URL short. */
const CHUNK = 150;
const M_PER_DEG = 111_320;

export const challenges = new Hono<AppEnv>().get(
  "/area",
  validate("query", areaChallengeQuerySchema),
  async (c) => {
    const userId = c.get("user").id;
    const { lat, lng } = c.req.valid("query");
    const dLat = AREA_RADIUS_M / M_PER_DEG;
    const dLng = dLat / Math.cos((lat * Math.PI) / 180);
    const found = await findTrees(c.env, [
      lng - dLng,
      lat - dLat,
      lng + dLng,
      lat + dLat,
    ]);
    // The box's corners are further than the radius: keep the circle.
    const trees = found.trees.filter(
      (tree) =>
        Math.hypot(
          (tree.lat - lat) * M_PER_DEG,
          (tree.lng - lng) * M_PER_DEG * Math.cos((lat * Math.PI) / 180),
        ) <= AREA_RADIUS_M,
    );

    const db = createAdminClient(c.env);
    const checks: AreaCheck[] = [];
    const ids = trees.map((tree) => tree.id);
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { data, error } = await db
        .from("tree_verifications")
        .select("tree_id, user_id, answer, created_at")
        .in("tree_id", ids.slice(i, i + CHUNK))
        .returns<AreaCheck[]>();
      if (error) return fail(c, 500, "server_error", "Could not read checks");
      checks.push(...data);
    }
    return c.json(areaChallenges(trees, checks, userId));
  },
);
