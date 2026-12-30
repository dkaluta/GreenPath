// This file deliberately keeps the whole login story in one place: the
// provider, the hook that reads it, and the route guard. That trips a rule
// about hot-reloading, whose only cost is that editing THIS file reloads the
// page instead of patching it. Worth it for having one file to read.
/* eslint-disable react-refresh/only-export-components */
import {
  createCredential,
  deserializeCredentialCreationOptions,
  serializeCredentialCreationResponse,
  webAuthnAbortService,
} from "@supabase/auth-js/dist/module/lib/webauthn";
import type { Session } from "@supabase/supabase-js";
import type { Address, Profile } from "@shared/schemas/profile";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { api } from "./api";
import { ADDRESS, SUPABASE_ENABLED } from "./config";
import { setAddress, t } from "./i18n";
import {
  forgetTemporary,
  mergeTemporary,
  rememberTemporary,
} from "./mergeAccounts";
import { aaguidFromRegistration, sameEmail, saveEmailFlow } from "./passkeys";
import { supabase } from "./supabase";

/*
 * How signing in works (Supabase Auth with passkeys; see
 * docs/02-supabase-setup.markdown):
 *
 * - Sign up: an email, the link or code sent to it, a generated username,
 *   then a passkey on this device.
 * - Sign in: the email, then the passkey.
 * - Lost the passkey, or on a new device: the email and a link again, then
 *   a new passkey.
 * - Not signed up: the first thing that needs an account (verifying a tree,
 *   a report, saving a walk) makes a temporary one, a Supabase anonymous
 *   user with a generated username like everyone's. "Save the account" adds
 *   an email and a passkey to that same user, so what they did stays theirs.
 *   Signing in to another account instead brings along everything done in
 *   the temporary one (./mergeAccounts.ts).
 *   A temporary account away for 30 days may lose its name to someone else,
 *   and gets a new one (server/lib/profiles.ts).
 *
 * The email is only ever used for those codes. It is never shown on screen,
 * and the server never returns it (docs/00-product.markdown).
 */

type AuthState = {
  /** The signed-in person, or null if nobody is signed in. */
  user: { id: string } | null;
  /** Their pseudonymous username, once the server has sent it. */
  profile: Profile | null;
  /**
   * True when someone is signed in (with an email code) but has no passkey
   * yet. They are sent back to /signin to make one before going on.
   */
  needsPasskey: boolean;
  /**
   * True for a temporary account: no email or passkey yet. Everything works;
   * signing out would lose it, so the menu offers to save it instead.
   */
  isTemporary: boolean;
  /** True while we are still checking. Show a spinner, not a login form. */
  loading: boolean;

  /** Opens the browser's passkey prompt and signs in as `email`. */
  signInWithPasskey: (email: string) => Promise<void>;
  /**
   * Emails a sign-in link (and a code, if the email template has one). `create` is true when signing up; when false
   * and no account has that email, nothing is sent, and we still say "sent"
   * so the screen does not reveal who has an account.
   */
  sendEmailCode: (
    email: string,
    create: boolean,
    /** Where to go once done, after following the emailed link. */
    from: string,
  ) => Promise<void>;
  /** Checks the code from the email, and signs in. */
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  /**
   * Makes a temporary account if nobody is signed in. Does nothing when
   * someone is, or when Supabase is not set up.
   */
  ensureAccount: () => Promise<void>;
  /**
   * Saves a temporary account with an email: Supabase emails a link (and,
   * with a custom template, a code) to confirm it.
   */
  claimWithEmail: (email: string, from: string) => Promise<void>;
  /** Checks the code from that email. The account is then saved. */
  verifyClaimCode: (email: string, code: string) => Promise<void>;
  /** Saves a new passkey for the signed-in person, on this device. */
  registerPasskey: () => Promise<void>;
  /**
   * How many passkeys the person has now, after the settings' list removed
   * one (client/features/passkeys). Zero sends them to make one.
   */
  setPasskeyCount: (count: number) => void;
  /** A new generated username. */
  rerollUsername: () => Promise<void>;
  /** Saves the form of address with the profile (client/lib/i18n). */
  saveAddress: (address: Address) => Promise<void>;
  signOut: () => Promise<void>;
};

type Account = {
  userId: string;
  profile: Profile | null;
  passkeyCount: number;
};

const AuthContext = createContext<AuthState | null>(null);

/** One being made: two screens asking at once must not make two accounts. */
let making: Promise<void> | null = null;

async function makeTemporary() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
}

/** Thrown when the passkey chosen belongs to a different email. */
export class WrongAccountError extends Error {
  readonly code = "wrong_account";
  constructor() {
    super("That passkey belongs to a different account.");
    this.name = "WrongAccountError";
  }
}

/**
 * Keeps track of who is signed in, for the whole app.
 * It is wrapped around everything in client/App.tsx.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  // If Supabase isn't configured yet there is nothing to check, so we are
  // never "loading".
  const [sessionLoading, setSessionLoading] = useState(SUPABASE_ENABLED);
  // The signed-in person's username and passkey count, tagged with whose
  // they are, so a stale answer for someone who just signed out is ignored.
  const [account, setAccount] = useState<Account | null>(null);

  const userId = session?.user.id ?? null;
  const isTemporary = session?.user.is_anonymous === true;

  const queryClient = useQueryClient();
  /** What a temporary account did moves to `id`, now signed in. */
  const bringAlong = useCallback(
    async (id: string) => {
      const moved = await mergeTemporary(localStorage, id, (token) =>
        api("/api/me/merge", { method: "POST", body: { token } }),
      );
      // The garden, the points, the notes: all of it may have grown.
      if (moved) await queryClient.invalidateQueries();
    },
    [queryClient],
  );
  // Signed in from a link in an email, or a merge that failed before.
  useEffect(() => {
    if (userId && !isTemporary) void bringAlong(userId);
  }, [userId, isTemporary, bringAlong]);

  useEffect(() => {
    if (!SUPABASE_ENABLED) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, next) => {
        setSession(next);
        setSessionLoading(false);
      },
    );

    return () => subscription.subscription.unsubscribe();
  }, []);

  // Once someone is signed in: their username (the server makes one the
  // first time), and whether they have a passkey yet.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    Promise.all([api<Profile>("/api/me"), supabase.auth.passkey.list()])
      .then(([profile, passkeys]) => {
        if (cancelled) return;
        // If the list fails, assume they have one rather than lock them out.
        const passkeyCount = passkeys.error ? 1 : passkeys.data.length;
        setAccount({ userId, profile, passkeyCount });
        syncAddress(profile);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Could not load the profile:", error);
        setAccount({ userId, profile: null, passkeyCount: 1 });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // After saving a temporary account: same user, so the effect above does
  // not run again. Asking for the profile tells the server it is saved now.
  async function refreshProfile() {
    const next = await api<Profile>("/api/me").catch(() => null);
    if (next)
      setAccount((old) => old && { ...old, profile: next, passkeyCount: 0 });
  }

  const user = useMemo(() => (userId ? { id: userId } : null), [userId]);
  const current = account && account.userId === userId ? account : null;
  const profile = current?.profile ?? null;
  const passkeyCount = current?.passkeyCount ?? null;
  const loading = sessionLoading || (user !== null && current === null);

  const value = useMemo<AuthState>(
    () => ({
      user,
      profile,
      needsPasskey: user !== null && !isTemporary && passkeyCount === 0,
      isTemporary,
      loading,

      async ensureAccount() {
        if (!SUPABASE_ENABLED) return;
        making ??= makeTemporary().finally(() => {
          making = null;
        });
        await making;
      },

      async claimWithEmail(email, from) {
        saveEmailFlow(localStorage, { mode: "claim", from });
        const { error } = await supabase.auth.updateUser(
          { email: email.trim() },
          { emailRedirectTo: `${window.location.origin}/auth/callback` },
        );
        if (error) throw error;
      },

      async verifyClaimCode(email, code) {
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: code,
          type: "email_change",
        });
        if (error) throw error;
        // Saved: the server marks the profile as no longer temporary.
        await refreshProfile();
      },

      async signInWithPasskey(email) {
        const before = (await supabase.auth.getSession()).data.session;
        // Not until the passkey turns out to be the right account's.
        forgetTemporary(localStorage);
        const { data, error } = await supabase.auth.signInWithPasskey();
        if (error) throw error;
        // The browser lets the person pick any passkey it has for this site.
        // Make sure it is the account they said.
        if (!sameEmail(data.user?.email, email)) {
          await supabase.auth.signOut();
          // Back in the temporary account, with everything done in it.
          if (before?.user.is_anonymous) await supabase.auth.setSession(before);
          throw new WrongAccountError();
        }
        rememberTemporary(localStorage, before);
        if (data.user) await bringAlong(data.user.id);
      },

      async sendEmailCode(email, create, from) {
        saveEmailFlow(localStorage, {
          mode: create ? "signUp" : "recover",
          from,
        });
        const { data } = await supabase.auth.getSession();
        rememberTemporary(localStorage, data.session);
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            shouldCreateUser: create,
            // The link in the email comes back here. With Supabase's own
            // email there is only a link; a custom template can add a code.
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (!error) return;
        // Recovering an address with no account: say nothing different.
        if (!create && error.code === "otp_disabled") return;
        throw error;
      },

      async verifyEmailCode(email, code) {
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: code,
          type: "email",
        });
        if (error) throw error;
      },

      async registerPasskey() {
        await registerPasskeyWithProvider();
        setAccount(
          (old) => old && { ...old, passkeyCount: old.passkeyCount + 1 },
        );
      },

      setPasskeyCount(count) {
        setAccount((old) => old && { ...old, passkeyCount: count });
      },

      async rerollUsername() {
        const next = await api<Profile>("/api/me/username/reroll", {
          method: "POST",
        });
        setAccount((old) => old && { ...old, profile: next });
      },

      async saveAddress(address) {
        const next = await api<Profile>("/api/me", {
          method: "PATCH",
          body: { address },
        });
        setAccount((old) => old && { ...old, profile: next });
      },

      async signOut() {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      },
    }),
    [user, profile, passkeyCount, loading, isTemporary, bringAlong],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

/**
 * supabase.auth.registerPasskey(), in its three steps, so the new passkey's
 * AAGUID can be read on the way (Supabase does not keep it) and saved for
 * the settings' list. The steps use supabase-js's own WebAuthn helpers, so
 * the prompt and its errors are the same as registerPasskey()'s. They are
 * not its public API: test adding a passkey after upgrading supabase-js.
 */
async function registerPasskeyWithProvider() {
  const start = await supabase.auth.passkey.startRegistration();
  if (start.error) throw start.error;
  const created = await createCredential({
    publicKey: deserializeCredentialCreationOptions(start.data.options),
    // As registerPasskey(): a new prompt cancels one still open.
    signal: webAuthnAbortService.createNewAbortSignal(),
  });
  if (created.error) throw created.error;
  const credential = serializeCredentialCreationResponse(created.data);
  const verified = await supabase.auth.passkey.verifyRegistration({
    challengeId: start.data.challenge_id,
    credential,
  });
  if (verified.error) throw verified.error;
  await savePasskeyProvider(
    verified.data.id,
    aaguidFromRegistration(credential),
  );
}

/**
 * Keeps which provider made a new passkey. Best effort: the passkey works
 * without it, and shows a plain key icon in the list.
 */
export async function savePasskeyProvider(
  passkeyId: string,
  aaguid: string | null,
) {
  if (!aaguid) return;
  await api(`/api/passkeys/${passkeyId}`, {
    method: "POST",
    body: { aaguid },
  }).catch((error: unknown) =>
    console.error("Could not save the passkey's provider:", error),
  );
}

/**
 * The form of address lives on this device and, once signed in, with the
 * profile. A choice saved with the profile wins (it reloads the page in that
 * form); a choice made here before signing in is saved to the profile.
 */
function syncAddress(profile: Profile) {
  if (profile.address) {
    if (profile.address !== ADDRESS) setAddress(profile.address);
  } else if (ADDRESS !== "plural") {
    api("/api/me", { method: "PATCH", body: { address: ADDRESS } }).catch(
      (error: unknown) => console.error("Could not save the address:", error),
    );
  }
}

/** Read the signed-in person from anywhere: `const { user } = useAuth();` */
export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }
  return context;
}

/**
 * For a screen that needs an account, such as the cameras: makes a temporary
 * one if nobody is signed in. `signedOut` is true only if that failed (say,
 * anonymous sign-ins are off), and the screen should ask to sign in.
 */
export function useStartAccount({
  enabled = true,
}: { enabled?: boolean } = {}) {
  const { user, loading, ensureAccount } = useAuth();
  const [failed, setFailed] = useState(false);
  const nobody = !loading && !user;
  const starting = SUPABASE_ENABLED && enabled && nobody && !failed;

  useEffect(() => {
    if (!starting) return;
    ensureAccount().catch((error: unknown) => {
      console.error("Could not start a temporary account:", error);
      setFailed(true);
    });
  }, [starting, ensureAccount]);

  return { user, starting, signedOut: nobody && !starting };
}

/**
 * Put routes inside this to require a login for all of them:
 *
 *     <Route element={<RequireAuth />}>
 *       <Route path="/events" element={<EventsPage />} />
 *     </Route>
 *
 * Nobody signed in gets a temporary account (if anonymous sign-ins are off,
 * or fail, they are sent to sign in). Someone signed in without a passkey
 * yet is sent to make one first.
 */
export function RequireAuth() {
  const { user, loading, needsPasskey } = useAuth();
  const location = useLocation();
  // Nobody signed in: a temporary account, rather than a sign-in wall.
  const { starting } = useStartAccount();

  if (loading || starting) return <main>{t.auth.loading}</main>;

  if (!user || needsPasskey) {
    // Remember where they were heading, so we can send them back after.
    return (
      <Navigate to="/signin" state={{ from: location.pathname }} replace />
    );
  }

  return <Outlet />;
}
