import { DurableObject } from "cloudflare:workers";
import type {
  PushSubscriptionJSON,
  WalkAlert,
  WalkAlertPayload,
} from "@shared/schemas/walkAlert";
import type { Bindings } from "./env";
import { sendPush, type VapidKeys } from "./lib/webPush";

/*
 * One browser's lock-screen alerts for a walk (routes/walkAlerts.ts): a
 * Durable Object per push subscription, named by its endpoint, holding the
 * alerts still to send and an alarm for the next one. Nothing in it says
 * who the walker is or where they are: only when to send which words.
 */

type Kept = { subscription: PushSubscriptionJSON; alerts: Due[] };
type Due = { at: number; payload: WalkAlertPayload };

/** An alert this late (the phone was off, say) is not worth sending. */
const STALE_MS = 2 * 60_000;

export class WalkAlerts extends DurableObject<Bindings> {
  /** These alerts replace any kept, the soonest first. */
  async schedule(
    subscription: PushSubscriptionJSON,
    alerts: WalkAlert[],
    now = Date.now(),
  ) {
    const due: Due[] = alerts
      .map((alert) => ({
        at: now + alert.in_s * 1000,
        payload: {
          title: alert.title,
          body: alert.body,
          tag: alert.tag,
          lang: alert.lang,
          url: "/navigate",
        },
      }))
      .sort((a, b) => a.at - b.at);
    if (due.length === 0) return this.cancel();
    await this.ctx.storage.put<Kept>("walk", { subscription, alerts: due });
    await this.ctx.storage.setAlarm(due[0].at);
  }

  async cancel() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async alarm() {
    const kept = await this.ctx.storage.get<Kept>("walk");
    const vapid = vapidKeys(this.env);
    if (!kept || !vapid) return this.cancel();
    const now = Date.now();
    const ready = kept.alerts.filter((alert) => alert.at <= now + 1000);
    const later = kept.alerts.filter((alert) => alert.at > now + 1000);
    for (const alert of ready) {
      if (now - alert.at > STALE_MS) continue;
      const status = await sendPush(
        kept.subscription,
        JSON.stringify(alert.payload),
        vapid,
      ).catch(() => 0);
      // The browser unsubscribed: nothing more to send it.
      if (status === 404 || status === 410) return this.cancel();
    }
    if (later.length === 0) return this.cancel();
    await this.ctx.storage.put<Kept>("walk", { ...kept, alerts: later });
    await this.ctx.storage.setAlarm(later[0].at);
  }
}

/** The VAPID keys from the secrets, or null when they are not set. */
export function vapidKeys(env: Bindings): VapidKeys | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return null;
  return {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT ?? "https://greenpath.org.il",
  };
}
