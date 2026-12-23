import type { SupabaseClient } from "@supabase/supabase-js";
import {
  generateUsername,
  type Address,
  type Profile,
} from "@shared/schemas/profile";

/*
 * Profiles: the pseudonymous username for each person, and how the app
 * addresses them in Hebrew and Arabic (a reading preference). The table is in
 * supabase/migrations/*_profiles.sql. Nothing else about the person is
 * stored there, and nothing here ever reads or returns an email.
 */

/** What saving a username can come back with. */
export type SaveResult = "saved" | "taken";

/**
 * The few database calls profiles need. Written as an interface so the logic
 * below can be tested without a database; `supabaseProfileStore` is the real
 * one.
 */
export type ProfileStore = {
  find(id: string): Promise<Profile | null>;
  /** "taken" when another person already has this username. */
  insert(id: string, username: string): Promise<SaveResult>;
  /** "taken" when another person already has this username. */
  updateUsername(id: string, username: string): Promise<SaveResult>;
  updateAddress(id: string, address: Address): Promise<void>;
  /** Marks the person as seen now, and whether the account is temporary. */
  touch(id: string, temporary: boolean): Promise<void>;
  /**
   * Who holds `username` if it is free to use: a temporary account last
   * seen before `before`. Null when nobody holds it that way.
   */
  staleHolder(username: string, before: Date): Promise<string | null>;
};

/**
 * A temporary account (not saved with an email) that has not opened the app
 * for this long leaves its username free to use. It keeps the name until
 * someone else is given it; then it gets a new one
 * (supabase/migrations/*_profiles_temporary.sql).
 */
export const FREE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * How many usernames to try before giving up. With about 46,000
 * combinations a clash is rare, so ten in a row means something else is
 * wrong.
 */
export const MAX_ATTEMPTS = 10;

export class UsernameExhaustedError extends Error {
  constructor() {
    super(`No free username after ${MAX_ATTEMPTS} attempts`);
    this.name = "UsernameExhaustedError";
  }
}

/**
 * Returns the person's profile, creating it with a generated username the
 * first time. Picks again when the username is taken.
 */
export async function getOrCreateProfile(
  store: ProfileStore,
  id: string,
  generate: () => string = generateUsername,
): Promise<Profile> {
  const existing = await store.find(id);
  if (existing) return existing;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const username = generate();
    const saved = await saveName(store, id, username, generate, () =>
      store.insert(id, username),
    );
    if (saved === "saved") {
      return { id, username, address: null };
    }
    // "taken" can also mean a second request for the same person created
    // the row a moment ago (two tabs opening at once). If so, use that.
    const raced = await store.find(id);
    if (raced) return raced;
  }
  throw new UsernameExhaustedError();
}

/**
 * Gives the person a new generated username, different from their current
 * one. People cannot type their own (docs/00-product.markdown).
 */
export async function rerollUsername(
  store: ProfileStore,
  id: string,
  generate: () => string = generateUsername,
): Promise<Profile> {
  const current = await getOrCreateProfile(store, id, generate);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const username = generate();
    if (username === current.username) continue;
    const saved = await saveName(store, id, username, generate, () =>
      store.updateUsername(id, username),
    );
    if (saved === "saved") {
      return { ...current, username };
    }
  }
  throw new UsernameExhaustedError();
}

/**
 * Saves `username` for `id` with `write`. When it is taken by a temporary
 * account that has been away for FREE_AFTER_MS, that account gets a new
 * generated name first, and the name is saved for `id`.
 */
async function saveName(
  store: ProfileStore,
  id: string,
  username: string,
  generate: () => string,
  write: () => Promise<SaveResult>,
  now = Date.now(),
): Promise<SaveResult> {
  const first = await write();
  if (first === "saved") return first;
  const holder = await store.staleHolder(
    username,
    new Date(now - FREE_AFTER_MS),
  );
  if (!holder || holder === id) return "taken";
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const next = generate();
    if (next === username) continue;
    if ((await store.updateUsername(holder, next)) === "saved") return write();
  }
  return "taken";
}

/** Saves how the app addresses the person: plural, feminine or masculine. */
export async function setAddress(
  store: ProfileStore,
  id: string,
  address: Address,
): Promise<Profile> {
  const profile = await getOrCreateProfile(store, id);
  await store.updateAddress(id, address);
  return { ...profile, address };
}

/** Postgres's code for "this would break a unique index". */
const UNIQUE_VIOLATION = "23505";

/** The real store, on Supabase. Pass it the admin client. */
export function supabaseProfileStore(db: SupabaseClient): ProfileStore {
  return {
    async find(id) {
      const { data, error } = await db
        .from("profiles")
        .select("id, username, address")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },

    async insert(id, username) {
      const { error } = await db.from("profiles").insert({ id, username });
      if (!error) return "saved";
      if (error.code === UNIQUE_VIOLATION) return "taken";
      throw error;
    },

    async updateUsername(id, username) {
      const { error } = await db
        .from("profiles")
        .update({ username })
        .eq("id", id);
      if (!error) return "saved";
      if (error.code === UNIQUE_VIOLATION) return "taken";
      throw error;
    },

    async updateAddress(id, address) {
      const { error } = await db
        .from("profiles")
        .update({ address })
        .eq("id", id);
      if (error) throw error;
    },

    async touch(id, temporary) {
      const { error } = await db
        .from("profiles")
        .update({ temporary, seen_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },

    async staleHolder(username, before) {
      const { data, error } = await db
        .from("profiles")
        .select("id")
        .eq("username", username)
        .eq("temporary", true)
        .lt("seen_at", before.toISOString())
        .maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },
  };
}
