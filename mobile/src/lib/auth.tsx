import type { Profile } from "@shared/schemas/profile";
import { APP_AUTH_PATH } from "@shared/app";
import {
  forgetTemporary,
  mergeTemporary,
  rememberTemporary,
} from "@client/lib/mergeAccounts";
import { sameEmail } from "@client/lib/passkeys";
import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ADDRESS, setAddress } from "./address";
import {
  getMe,
  mergeAccount,
  rerollUsername,
  saveAddress,
  API_URL,
} from "./api";
import * as passkeys from "./passkeys";
import { supabase, SUPABASE_ENABLED } from "./supabase";

/*
 * Who is signed in, for the whole app: the web's rules
 * (client/lib/auth.tsx, docs/03-passkeys.markdown) with the phone's
 * passkeys.
 *
 * - Sign in: the email, then a passkey. The passkey must belong to that
 *   email, or the app signs out again and says so.
 * - Sign up, or a lost passkey: the email, then the link (or code) sent to
 *   it, then a passkey on this phone. The link is a universal link
 *   (shared/app.ts) that opens the app with the session in it.
 * - Not signed up: photographing a tree makes a temporary account, a
 *   Supabase anonymous user. An email and a passkey save it; signing in to
 *   another account brings along everything done in it.
 *
 * The email is only used for those codes; it is never shown or stored here.
 */

type AuthState = {
  ready: boolean;
  enabled: boolean;
  session: Session | null;
  profile: Profile | null;
  /** Signed in with an email code but no passkey yet. */
  needsPasskey: boolean;
  /** No email or passkey yet: signing out would lose it, saving keeps it. */
  isTemporary: boolean;
  /** Makes a temporary account, if nobody is signed in. */
  ensureAccount: () => Promise<void>;
  /** Saves a temporary account with an email: a link or code is sent to it. */
  claimWithEmail: (email: string) => Promise<void>;
  verifyClaimCode: (email: string, code: string) => Promise<void>;
  signInWithPasskey: (email: string) => Promise<void>;
  sendEmailCode: (email: string, create: boolean) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  registerPasskey: () => Promise<void>;
  rerollUsername: () => Promise<void>;
  signOut: () => Promise<void>;
};

/** Thrown when the passkey chosen belongs to a different email. */
export class WrongAccountError extends Error {
  readonly code = "wrong_account";
  constructor() {
    super("That passkey belongs to a different account.");
    this.name = "WrongAccountError";
  }
}

const AuthContext = createContext<AuthState | null>(null);

/** One being made: two screens asking at once must not make two accounts. */
let making: Promise<void> | null = null;

async function makeTemporary() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!SUPABASE_ENABLED);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [passkeyCount, setPasskeyCount] = useState<number | null>(null);
  const userId = session?.user.id ?? null;
  const isTemporary = session?.user.is_anonymous === true;

  const queryClient = useQueryClient();
  /** What a temporary account did moves to `id`, now signed in. */
  const bringAlong = useCallback(
    async (id: string) => {
      const moved = await mergeTemporary(localStorage, id, mergeAccount);
      if (moved) await queryClient.invalidateQueries();
    },
    [queryClient],
  );
  // Signed in from a link in an email, or a merge that failed before.
  useEffect(() => {
    if (userId && !isTemporary) void bringAlong(userId);
  }, [userId, isTemporary, bringAlong]);
  // Saved: tell the server the account is no longer temporary, so its name
  // is not given away.
  useEffect(() => {
    if (userId && !isTemporary) void getMe().catch(() => undefined);
  }, [userId, isTemporary]);

  useEffect(() => {
    if (!SUPABASE_ENABLED) return;
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) =>
      setSession(next),
    );
    return () => data.subscription.unsubscribe();
  }, []);

  // The emailed link opens the app with the session in its fragment.
  const url = Linking.useLinkingURL();
  useEffect(() => {
    if (url) void takeSessionFromLink(url);
  }, [url]);

  // The username (made by the server on the first call) and passkeys.
  useEffect(() => {
    if (!userId) return;
    let current = true;
    void Promise.all([getMe(), supabase.auth.passkey.list()]).then(
      ([me, list]) => {
        if (!current) return;
        setProfile(me);
        syncAddress(me);
        setPasskeyCount(list.data?.length ?? 0);
      },
      () => {},
    );
    return () => {
      current = false;
      setProfile(null);
      setPasskeyCount(null);
    };
  }, [userId]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      enabled: SUPABASE_ENABLED,
      session,
      profile,
      needsPasskey: session !== null && !isTemporary && passkeyCount === 0,
      isTemporary,

      async ensureAccount() {
        if (!SUPABASE_ENABLED) return;
        making ??= makeTemporary().finally(() => {
          making = null;
        });
        await making;
      },

      async claimWithEmail(email) {
        const { error } = await supabase.auth.updateUser(
          { email: email.trim() },
          { emailRedirectTo: `${API_URL}${APP_AUTH_PATH}` },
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
      },

      async signInWithPasskey(email) {
        const before = (await supabase.auth.getSession()).data.session;
        // Not until the passkey turns out to be the right account's.
        forgetTemporary(localStorage);
        const data = await passkeys.signInWithPasskey();
        if (!sameEmail(data.user?.email, email)) {
          await supabase.auth.signOut();
          // Back in the temporary account, with everything done in it.
          if (before?.user.is_anonymous) await supabase.auth.setSession(before);
          throw new WrongAccountError();
        }
        rememberTemporary(localStorage, before);
        if (data.user) await bringAlong(data.user.id);
      },

      async sendEmailCode(email, create) {
        const { data } = await supabase.auth.getSession();
        rememberTemporary(localStorage, data.session);
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            shouldCreateUser: create,
            emailRedirectTo: `${API_URL}${APP_AUTH_PATH}`,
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
        await passkeys.registerPasskey();
        setPasskeyCount((count) => (count ?? 0) + 1);
      },

      async rerollUsername() {
        setProfile(await rerollUsername());
      },

      async signOut() {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      },
    }),
    [ready, session, isTemporary, profile, passkeyCount, bringAlong],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>.");
  return context;
}

/**
 * For a screen that needs an account, such as the cameras: makes a temporary
 * one if nobody is signed in, as the web's useStartAccount. `signedOut` is
 * true only if that failed, and the screen should ask to sign in.
 */
export function useStartAccount({
  enabled = true,
}: { enabled?: boolean } = {}) {
  const { session, ready, ensureAccount } = useAuth();
  const [failed, setFailed] = useState(false);
  const nobody = ready && !session;
  const starting = SUPABASE_ENABLED && enabled && nobody && !failed;

  useEffect(() => {
    if (!starting) return;
    ensureAccount().catch((error: unknown) => {
      console.error("Could not start a temporary account:", error);
      setFailed(true);
    });
  }, [starting, ensureAccount]);

  return { session, signedOut: nobody && !starting };
}

/** https://…/auth/app#access_token=…&refresh_token=… → a session. */
async function takeSessionFromLink(url: string) {
  if (!url.includes(APP_AUTH_PATH)) return;
  const fragment = url.split("#")[1] ?? "";
  const params = new URLSearchParams(fragment);
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (access_token && refresh_token) {
    await supabase.auth.setSession({ access_token, refresh_token });
  }
}

/**
 * The form of address lives on this phone and, once signed in, with the
 * profile, as on the web. A choice saved with the profile wins (the app
 * restarts in that form); one made here before signing in is saved to it.
 */
function syncAddress(profile: Profile) {
  if (profile.address) {
    if (profile.address !== ADDRESS) setAddress(profile.address);
  } else if (ADDRESS !== "plural") {
    saveAddress(ADDRESS).catch((error: unknown) =>
      console.error("Could not save the address:", error),
    );
  }
}
