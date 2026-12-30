import { SAME_TREE_DAYS } from "@shared/points";
import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Signing in from a temporary account (client/lib/auth.tsx) brings along
 * what was done in it: the two accounts are put together, so no tree is
 * lost. The moving itself is one transaction in the database,
 * supabase/migrations/*_merge_accounts.sql.
 */

/**
 * How long after it ran out the temporary account's token still proves whose
 * it was, in seconds. The way in can be long: a link in an email, on a phone
 * that then goes offline.
 */
export const MERGE_WITHIN_S = 7 * 24 * 60 * 60;

/** Written as an interface so the route can be tested without a database. */
export type MergeStore = {
  /** Whether the account is there, and not saved with an email since. */
  isTemporary(id: string): Promise<boolean>;
  merge(from: string, to: string): Promise<void>;
};

/** The real store, on Supabase. Pass it the admin client. */
export function supabaseMergeStore(db: SupabaseClient): MergeStore {
  return {
    async isTemporary(id) {
      const { data, error } = await db.auth.admin.getUserById(id);
      if (error?.status === 404) return false;
      if (error) throw error;
      return data.user.is_anonymous === true;
    },
    async merge(from, to) {
      const { error } = await db.rpc("merge_accounts", {
        p_from: from,
        p_to: to,
        p_again: `${SAME_TREE_DAYS} days`,
      });
      if (error) throw error;
    },
  };
}
