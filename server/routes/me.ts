import { Hono, type Context } from "hono";
import { z } from "zod";
import { addressSchema } from "@shared/schemas/profile";
import type { AppEnv } from "../env";
import {
  getOrCreateProfile,
  rerollUsername,
  setAddress,
  supabaseProfileStore,
  type ProfileStore,
} from "../lib/profiles";
import { createAdminClient } from "../lib/supabase";

/**
 * Who am I? Returns `{ id, username, address }` and nothing else: never
 * the email
 * (docs/00-product.markdown, "Usernames are pseudonymous").
 *
 * Requires a login. The user comes from the auth middleware, which already
 * checked the token - so by the time we get here, `c.get("user")` is
 * trustworthy.
 *
 * `getStore` is there so tests can swap in a fake database.
 */
export function createMeRoutes(
  getStore: (c: Context<AppEnv>) => ProfileStore = (c) =>
    supabaseProfileStore(createAdminClient(c.env)),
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
  );
}

export const me = createMeRoutes();
