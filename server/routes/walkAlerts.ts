import {
  cancelWalkAlertsSchema,
  scheduleWalkAlertsSchema,
  type WalkAlertKey,
} from "@shared/schemas/walkAlert";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { vapidKeys } from "../walkAlerts";

/*
 * Lock-screen alerts for a walk on the mobile web. Public: a walk needs no
 * account. A browser can only be sent to by its own push subscription,
 * which only it knows, and only at the push services' addresses
 * (shared/schemas/walkAlert.ts).
 *
 *   GET    /api/walk-alerts/key  the server's VAPID public key
 *   PUT    /api/walk-alerts      send these alerts at these times
 *   DELETE /api/walk-alerts      send none (the page is in view again)
 *
 * Needs the WALK_ALERTS Durable Object (wrangler.jsonc) and the VAPID
 * secrets (server/env.ts). Without them the key is null, and the walk
 * alerts only while its page is open.
 */
export const walkAlerts = new Hono<AppEnv>()
  .get("/key", (c) => {
    const body: WalkAlertKey = {
      key: c.env.WALK_ALERTS ? (vapidKeys(c.env)?.publicKey ?? null) : null,
    };
    return c.json(body);
  })
  .put("/", validate("json", scheduleWalkAlertsSchema), async (c) => {
    const namespace = c.env.WALK_ALERTS;
    if (!namespace || !vapidKeys(c.env))
      return fail(c, 503, "unavailable", "Walk alerts are not set up.");
    const { subscription, alerts } = c.req.valid("json");
    const stub = namespace.get(namespace.idFromName(subscription.endpoint));
    await stub.schedule(subscription, alerts);
    return c.body(null, 204);
  })
  .delete("/", validate("json", cancelWalkAlertsSchema), async (c) => {
    const namespace = c.env.WALK_ALERTS;
    if (!namespace) return c.body(null, 204);
    const { endpoint } = c.req.valid("json");
    await namespace.get(namespace.idFromName(endpoint)).cancel();
    return c.body(null, 204);
  });
