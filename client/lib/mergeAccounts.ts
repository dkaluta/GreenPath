/*
 * Signing in from a temporary account (./auth.tsx) brings along what was
 * done in it, so no tree is lost: POST /api/me/merge, with the temporary
 * account's token to show it was theirs.
 *
 * Signing in replaces that account's session, and may go through a link in
 * an email that opens a new page, so its token is kept here until the server
 * has moved everything. If that fails (no connection), the next time the
 * app opens tries again. Shared with the phone app.
 */

const KEY = "greenpath.mergeFrom";
/** The server takes the token this long after it ran out (MERGE_WITHIN_S). */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Waiting = { userId: string; token: string; at: number };

/** The parts of a Supabase session used here. */
type SessionLike = {
  access_token: string;
  user: { id: string; is_anonymous?: boolean };
} | null;

/** Before signing in: remembers the temporary account, if it is one. */
export function rememberTemporary(
  storage: Store,
  session: SessionLike,
  now = Date.now(),
) {
  if (session?.user.is_anonymous !== true) return;
  const waiting: Waiting = {
    userId: session.user.id,
    token: session.access_token,
    at: now,
  };
  try {
    storage.setItem(KEY, JSON.stringify(waiting));
  } catch (error) {
    console.error("Could not remember the temporary account:", error);
  }
}

export function forgetTemporary(storage: Store) {
  try {
    storage.removeItem(KEY);
  } catch {
    // Nothing could have been saved there either.
  }
}

function read(storage: Store, now: number): Waiting | null {
  try {
    const value = JSON.parse(
      storage.getItem(KEY) ?? "null",
    ) as Partial<Waiting> | null;
    if (
      typeof value?.userId === "string" &&
      typeof value.token === "string" &&
      typeof value.at === "number" &&
      now - value.at < MAX_AGE_MS
    )
      return value as Waiting;
  } catch {
    // Not ours, or storage is off.
  }
  return null;
}

/**
 * Signed in as `userId`: moves what the remembered temporary account did to
 * it. True if anything moved, so the screens can load again. Never throws:
 * signing in goes on either way.
 */
export async function mergeTemporary(
  storage: Store,
  userId: string,
  post: (token: string) => Promise<{ merged: boolean }>,
  now = Date.now(),
): Promise<boolean> {
  const waiting = read(storage, now);
  // None, or that account itself was saved: nothing has to move.
  if (!waiting || waiting.userId === userId) {
    forgetTemporary(storage);
    return false;
  }
  try {
    const { merged } = await post(waiting.token);
    forgetTemporary(storage);
    return merged;
  } catch (error) {
    console.error("Could not bring the temporary account along:", error);
    // The server will never take it: stop asking. Anything else (no
    // connection, a server error, a login to renew) is worth another try.
    const { status } = error as { status?: unknown };
    if (status === 400) forgetTemporary(storage);
    return false;
  }
}
