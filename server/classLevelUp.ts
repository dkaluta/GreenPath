import { DurableObject } from "cloudflare:workers";
import type { ClassLevelUp } from "@shared/schemas/classLevelUp";
import type { Bindings } from "./env";

/*
 * The last "level up, everyone" of demo mode (routes/demo.ts): one Durable
 * Object for the whole app, so every phone that asks sees it at once. It
 * keeps only an id and a time: not who sent it, nor who asked.
 */

type Sent = { id: string; at: number };

export class ClassLevelUps extends DurableObject<Bindings> {
  async send(): Promise<ClassLevelUp> {
    const sent: Sent = { id: crypto.randomUUID(), at: Date.now() };
    await this.ctx.storage.put<Sent>("last", sent);
    return { id: sent.id, age_ms: 0 };
  }

  async last(): Promise<ClassLevelUp> {
    const sent = await this.ctx.storage.get<Sent>("last");
    if (!sent) return { id: null, age_ms: 0 };
    return { id: sent.id, age_ms: Math.max(0, Date.now() - sent.at) };
  }
}
