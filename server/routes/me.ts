import { Hono, type Context } from "hono";
import { errors as joseErrors } from "jose";
import { z } from "zod";
import { addressSchema } from "@shared/schemas/profile";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import {
  MERGE_WITHIN_S,
  supabaseMergeStore,
  type MergeStore,
} from "../lib/mergeAccounts";
import {
  getOrCreateProfile,
  rerollUsername,
  setAddress,
  supabaseProfileStore,
  type ProfileStore,
} from "../lib/profiles";
import { createAdminClient } from "../lib/supabase";
import { readToken } from "../middleware/auth";

/**
 * Who am I? Returns `{ id, username, address }` and nothing else: never
 * the email
 * (docs/00-product.markdown, "Usernames are pseudonymous").
 *
 * Requires a login. The user comes from the auth middleware, which already
 * checked the token - so by the time we get here, `c.get("user")` is
 * trustworthy.
 *
 * `getStore` and `getMergeStore` are there so tests can swap in a fake
 * database.
 */
export function createMeRoutes(
  getStore: (c: Context<AppEnv>) => ProfileStore = (c) =>
    supabaseProfileStore(createAdminClient(c.env)),
  getMergeStore: (c: Context<AppEnv>) => MergeStore = (c) =>
    supabaseMergeStore(createAdminClient(c.env)),
) {
  return (
    new Hono<AppEnv>()
      // The first call creates the profile, with a generated username.
      // Opening the app counts as being seen: a temporary account keeps its
      // name while it keeps coming back (server/lib/profiles.ts).
      .get("/", async (c) => {
        const { id, temporary = false } = c.get("user");
        const store = getStore(c);
        const profile = await getOrCreateProfile(store, id);
        // Best effort: the profile still comes back if this fails (say,
        // before supabase/migrations/*_profiles_temporary.sql has run).
        await store
          .touch(id, temporary)
          .catch((error: unknown) =>
            console.error("Could not mark the profile as seen:", error),
          );
        return c.json(profile);
      })

      // A new generated username. People never type their own.
      .post("/username/reroll", async (c) => {
        const profile = await rerollUsername(getStore(c), c.get("user").id);
        return c.json(profile);
      })

      // How the app addresses them in Hebrew and Arabic.
      .patch("/", async (c) => {
        const body = z
          .object({ address: addressSchema })
          .safeParse(await c.req.json().catch(() => null));
        if (!body.success) return c.json({ error: "Bad address" }, 400);
        const profile = await setAddress(
          getStore(c),
          c.get("user").id,
          body.data.address,
        );
        return c.json(profile);
      })

      /*
       * POST /api/me/merge { token } - moves everything done in a temporary
       * account to the caller's. The token is the temporary account's own,
       * from before signing in: having it is what shows the two are the same
       * person. An account saved with an email is never taken apart, and
       * asking twice is harmless.
       */
      .post("/merge", async (c) => {
        const body = z
          .object({ token: z.string().min(1).max(8192) })
          .safeParse(await c.req.json().catch(() => null));
        if (!body.success)
          return fail(c, 400, "bad_request", "No account to merge was given.");
        const { id, temporary = false } = c.get("user");
        // The other way round, everything would be in the one that can be lost.
        if (temporary)
          return fail(c, 409, "temporary_account", "Save this account first.");

        const from = await readToken(c.env.SUPABASE_URL, body.data.token, {
          expiredBy: MERGE_WITHIN_S,
        }).catch((error: unknown) => {
          if (
            error instanceof joseErrors.JOSEError &&
            !(error instanceof joseErrors.JWKSTimeout)
          )
            return null;
          throw error;
        });
        if (!from?.temporary)
          return fail(c, 400, "bad_token", "That is not a temporary account.");
        const store = getMergeStore(c);
        if (from.id === id || !(await store.isTemporary(from.id)))
          return c.json({ merged: false });

        // The row the address and the lock are on.
        await getOrCreateProfile(getStore(c), id);
        await store.merge(from.id, id);
        return c.json({ merged: true });
      })
  );
}

export const me = createMeRoutes();
