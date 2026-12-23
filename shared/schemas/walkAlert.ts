import { z } from "zod";

/*
 * Lock-screen alerts for a walk on the mobile web (server/routes/
 * walkAlerts.ts): while the walk's page is out of view, the server sends
 * the "עץ לאימות" alerts by Web Push at the times the walker should reach
 * each tree. See docs/12-design-review.markdown.
 */

/** The push services browsers use. Anything else is refused. */
export const PUSH_HOSTS = [
  "fcm.googleapis.com", // Chrome, Edge, Samsung Internet
  "updates.push.services.mozilla.com", // Firefox
  "web.push.apple.com", // Safari (a Home Screen web app on iPhone)
  "wns2-par02p.notify.windows.com",
] as const;

/** Whether `endpoint` is an https address at one of the push services. */
export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname;
  return (
    PUSH_HOSTS.some((known) => host === known) ||
    host.endsWith(".push.apple.com") ||
    host.endsWith(".notify.windows.com")
  );
}

/** A browser's push subscription, as PushSubscription.toJSON() gives it. */
export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .max(1000)
    .refine(isPushEndpoint, "Not a push service's address"),
  keys: z.object({
    p256dh: z.string().min(80).max(100),
    auth: z.string().min(16).max(32),
  }),
});
export type PushSubscriptionJSON = z.infer<typeof pushSubscriptionSchema>;

/** The longest wait the server keeps an alert for: a long walk. */
export const MAX_ALERT_DELAY_S = 3 * 60 * 60;

export const walkAlertSchema = z.object({
  /** Seconds from now. */
  in_s: z.number().int().min(0).max(MAX_ALERT_DELAY_S),
  title: z.string().min(1).max(80),
  body: z.string().max(200),
  /** The same tag replaces an alert already shown, as for one tree. */
  tag: z.string().min(1).max(64),
  /** The words' language, so the phone shows them right to left. */
  lang: z.enum(["he", "ar", "en"]).default("he"),
});
export type WalkAlert = z.infer<typeof walkAlertSchema>;

/** PUT /api/walk-alerts: these alerts replace any kept for this browser. */
export const scheduleWalkAlertsSchema = z.object({
  subscription: pushSubscriptionSchema,
  alerts: z.array(walkAlertSchema).max(20),
});

/** DELETE /api/walk-alerts: none any more (the page is back in view). */
export const cancelWalkAlertsSchema = z.object({
  endpoint: pushSubscriptionSchema.shape.endpoint,
});

/** GET /api/walk-alerts/key: the server's VAPID key; null when unset. */
export type WalkAlertKey = { key: string | null };

/** What a push carries to the service worker (client/public/sw.js). */
export type WalkAlertPayload = {
  title: string;
  body: string;
  tag: string;
  lang: "he" | "ar" | "en";
  url: string;
};
