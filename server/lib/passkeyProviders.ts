import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  PasskeyProvider,
  PasskeyProviderItem,
} from "@shared/schemas/passkey";
import snapshot from "./passkeyProviders.json";

/*
 * Passkey providers by AAGUID: a snapshot of the community list, made by
 * scripts/passkey-aaguids.ts (the list itself is being retired). An AAGUID
 * is the authenticator's model, not the person's: every iPhone's Apple
 * Passwords has the same one, so it says nothing about who they are.
 */

type Entry = { name: string; light?: string; dark?: string };
const PROVIDERS = snapshot as Record<string, Entry>;

const ZERO = "00000000-0000-0000-0000-000000000000";

/** The provider for an AAGUID, or null when unknown (or all zeros). */
export function providerFor(aaguid: string): PasskeyProvider | null {
  const key = aaguid.toLowerCase();
  if (key === ZERO || !Object.hasOwn(PROVIDERS, key)) return null;
  const entry = PROVIDERS[key];
  return { name: entry.name, iconLight: entry.light, iconDark: entry.dark };
}

/** One row of public.passkey_providers. */
export type PasskeyAaguid = { passkeyId: string; aaguid: string };

/**
 * The few database calls the passkey routes need, as an interface so they
 * can be tested without a database. Every call is for one person: a row is
 * keyed by their id and the passkey's, so nobody can touch another's.
 */
export type PasskeyStore = {
  list(userId: string): Promise<PasskeyAaguid[]>;
  save(userId: string, row: PasskeyAaguid): Promise<void>;
  remove(userId: string, passkeyId: string): Promise<void>;
};

export function supabasePasskeyStore(db: SupabaseClient): PasskeyStore {
  return {
    async list(userId) {
      const { data, error } = await db
        .from("passkey_providers")
        .select("passkey_id, aaguid")
        .eq("user_id", userId);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        passkeyId: row.passkey_id as string,
        aaguid: row.aaguid as string,
      }));
    },
    async save(userId, { passkeyId, aaguid }) {
      const { error } = await db
        .from("passkey_providers")
        .upsert(
          { user_id: userId, passkey_id: passkeyId, aaguid },
          { onConflict: "user_id,passkey_id" },
        );
      if (error) throw error;
    },
    async remove(userId, passkeyId) {
      const { error } = await db
        .from("passkey_providers")
        .delete()
        .eq("user_id", userId)
        .eq("passkey_id", passkeyId);
      if (error) throw error;
    },
  };
}

/** The person's passkeys that we know the provider of, or not. */
export async function listProviders(
  store: PasskeyStore,
  userId: string,
): Promise<PasskeyProviderItem[]> {
  const rows = await store.list(userId);
  return rows.map(({ passkeyId, aaguid }) => ({
    passkeyId,
    provider: providerFor(aaguid),
  }));
}
