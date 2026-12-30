import {
  AREA_RADIUS_M,
  areaChallengeQuerySchema,
} from "@shared/schemas/areaChallenge";
import {
  STREET_RADIUS_M,
  streetQuerySchema,
  type StreetMapped,
} from "@shared/schemas/street";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { areaChallenges, type AreaCheck } from "../lib/areaChallenges";
import { checkedTreesIn } from "../lib/routing/verify";
import { streetIn, streetTile } from "../lib/street";
import { createAdminClient } from "../lib/supabase";
import { loadMapTile } from "../lib/tiles/baseMap";
import { findTrees } from "./trees";

/*
 * GET /api/challenges/area?lat=&lng=: for a part of town that is already
 * mapped, the challenges that give a reason to walk it again, with the
 * logged-in person's progress this month (server/lib/areaChallenges.ts).
 *
 * GET /api/challenges/street?lat=&lng=&lang=: the street a tree stands on
 * and how much of it people have checked, for the summary of a walk.
 */

/** Tree ids per query, to keep the request URL short. */
const CHUNK = 150;
const M_PER_DEG = 111_320;

export const challenges = new Hono<AppEnv>()
  .get("/area", validate("query", areaChallengeQuerySchema), async (c) => {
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
  })
  .get("/street", validate("query", streetQuerySchema), async (c) => {
    const { lat, lng, lang } = c.req.valid("query");
    const at = { lat, lng };
    const none: StreetMapped = { street: null, trees: 0, share: 0 };
    try {
      const street = streetIn(await loadMapTile(streetTile(at)), at);
      if (!street) return c.json(none);

      // In four boxes: one of them all could hold more trees than an answer.
      const dLat = STREET_RADIUS_M / M_PER_DEG;
      const dLng = dLat / Math.cos((lat * Math.PI) / 180);
      const found = await Promise.all(
        (
          [
            [-1, -1],
            [0, -1],
            [-1, 0],
            [0, 0],
          ] as const
        ).map(([x, y]) =>
          findTrees(c.env, [
            lng + x * dLng,
            lat + y * dLat,
            lng + (x + 1) * dLng,
            lat + (y + 1) * dLat,
          ]),
        ),
      );
      const ids = new Set(
        found.flatMap(({ trees }) =>
          trees.filter((tree) => street.has(tree)).map((tree) => tree.id),
        ),
      );
      if (ids.size === 0) return c.json(none);
      const checked = await checkedTreesIn(c.env)([...ids]);
      return c.json({
        street: street.names[`name:${lang}`] ?? street.names.name ?? null,
        trees: ids.size,
        share: checked.size / ids.size,
      } satisfies StreetMapped);
    } catch (error) {
      console.error("read a street's checks failed:", error);
      return fail(c, 500, "server_error", "Could not read the street");
    }
  });
