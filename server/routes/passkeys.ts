import { Hono, type Context } from "hono";
import { passkeyAaguidSchema, uuidSchema } from "@shared/schemas/passkey";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import {
  listProviders,
  supabasePasskeyStore,
  type PasskeyStore,
} from "../lib/passkeyProviders";
import { createAdminClient } from "../lib/supabase";

/**
 * Which provider made each of the person's passkeys, for the list in the
 * settings. The passkeys themselves (adding, renaming, removing) are
 * Supabase's, done by the browser with the person's own token; this only
 * keeps the AAGUID the browser read when the passkey was made.
 *
 * Requires a login. `getStore` is there so tests can swap in a fake.
 */
export function createPasskeyRoutes(
  getStore: (c: Context<AppEnv>) => PasskeyStore = (c) =>
    supabasePasskeyStore(createAdminClient(c.env)),
) {
  return (
    new Hono<AppEnv>()
      .get("/", async (c) => {
        return c.json(await listProviders(getStore(c), c.get("user").id));
      })

      // Right after a passkey is made: its id from Supabase, its AAGUID
      // from the browser. Only the person's own row is ever written.
      .post("/:id", async (c) => {
        const id = uuidSchema.safeParse(c.req.param("id"));
        const body = passkeyAaguidSchema.safeParse(
          await c.req.json().catch(() => null),
        );
        if (!id.success || !body.success) {
          return fail(c, 400, "invalid_input", "That is not a passkey.");
        }
        await getStore(c).save(c.get("user").id, {
          passkeyId: id.data,
          aaguid: body.data.aaguid,
        });
        return c.body(null, 204);
      })

      // After the passkey is removed from Supabase.
      .delete("/:id", async (c) => {
        const id = uuidSchema.safeParse(c.req.param("id"));
        if (!id.success) {
          return fail(c, 400, "invalid_input", "That is not a passkey.");
        }
        await getStore(c).remove(c.get("user").id, id.data);
        return c.body(null, 204);
      })
  );
}

export const passkeys = createPasskeyRoutes();
