import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { recognizerFor, recognizeUnfinished } from "../lib/treeRecognition";

/*
 * Jobs for whoever runs the app, not for people using it. They are not
 * behind the login: instead the caller sends the server's secret key
 * (SUPABASE_SECRET_KEY) as a bearer token. Whoever has that key can already
 * do anything to the database, so this gives nobody anything new.
 *
 *     curl -X POST https://<your app>/api/maintenance/recognize \
 *       -H "Authorization: Bearer $SUPABASE_SECRET_KEY"
 */

export const maintenance = new Hono<AppEnv>()
  .use(async (c, next) => {
    const header = c.req.header("Authorization") ?? "";
    const key = c.env.SUPABASE_SECRET_KEY;
    if (!key || !(await sameSecret(header, `Bearer ${key}`))) {
      return fail(c, 401, "unauthorized", "This needs the server's key.");
    }
    await next();
  })

  // POST /api/maintenance/recognize?limit=10 - re-run tree recognition for
  // reports left "failed", or "queued" for over 10 minutes. Waits for them.
  .post(
    "/recognize",
    validate(
      "query",
      z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) }),
    ),
    async (c) => {
      // Not cut off by waitUntil here, so each photo can take longer.
      const recognizer = recognizerFor(c.env, {
        timeoutMs: 120_000,
        maxRetries: 2,
      });
      if (!recognizer) {
        return fail(
          c,
          503,
          "not_configured",
          "Tree recognition is off: ANTHROPIC_API_KEY is not set.",
        );
      }
      const { limit } = c.req.valid("query");
      const { ids } = await recognizeUnfinished(c.env, recognizer, { limit });
      return c.json({ tried: ids.length, ids });
    },
  );

/** Compares two secrets without leaking, through timing, how much matched. */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const digest = async (s: string) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    );
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
