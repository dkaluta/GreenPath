/*
 * Small, pure helpers for the sign-in screen: can this browser use passkeys,
 * and what went wrong when something failed. Kept apart from auth.tsx so
 * they can be tested without a browser.
 */

export type PasskeySupport = "supported" | "insecure" | "unsupported";

/**
 * Whether this browser can use passkeys at all.
 *
 * "insecure" means the browser would support them but the page is not on
 * https (or localhost): browsers hide WebAuthn there, so the fix is the
 * address, not the browser.
 */
export function passkeySupport(
  win: {
    isSecureContext?: boolean;
    PublicKeyCredential?: unknown;
    navigator?: { credentials?: unknown };
  } = window,
): PasskeySupport {
  if (win.isSecureContext === false) return "insecure";
  if (typeof win.PublicKeyCredential !== "function") return "unsupported";
  if (!win.navigator?.credentials) return "unsupported";
  return "supported";
}

/** The kinds of failure the sign-in screen explains, each with its own text. */
export type AuthErrorKind =
  | "cancelled"
  | "alreadyRegistered"
  | "unknownPasskey"
  | "expired"
  | "verificationFailed"
  | "passkeysOff"
  | "wrongSite"
  | "badCode"
  | "badEmail"
  | "tooManyTries"
  | "wrongAccount"
  | "tooManyPasskeys"
  | "emailTaken"
  | "generic";

const BY_CODE: Record<string, AuthErrorKind> = {
  // From the browser's WebAuthn ceremony (supabase-js WebAuthnError codes).
  ERROR_CEREMONY_ABORTED: "cancelled",
  ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: "alreadyRegistered",
  ERROR_INVALID_DOMAIN: "wrongSite",
  ERROR_INVALID_RP_ID: "wrongSite",
  // From Supabase Auth.
  webauthn_credential_exists: "alreadyRegistered",
  too_many_passkeys: "tooManyPasskeys",
  webauthn_credential_not_found: "unknownPasskey",
  webauthn_challenge_not_found: "expired",
  webauthn_challenge_expired: "expired",
  webauthn_verification_failed: "verificationFailed",
  passkey_disabled: "passkeysOff",
  otp_expired: "badCode",
  email_address_invalid: "badEmail",
  validation_failed: "badEmail",
  over_email_send_rate_limit: "tooManyTries",
  over_request_rate_limit: "tooManyTries",
  // Saving a temporary account with an email that already has one.
  email_exists: "emailTaken",
  // Ours: the passkey picked belongs to a different email (client/lib/auth.tsx).
  wrong_account: "wrongAccount",
};

/** The browser's own names for the same failures (DOMException.name). */
const BY_NAME: Record<string, AuthErrorKind> = {
  // Cancelled, timed out, or no passkey chosen. Browsers deliberately do
  // not say which.
  NotAllowedError: "cancelled",
  AbortError: "cancelled",
  InvalidStateError: "alreadyRegistered",
  SecurityError: "wrongSite",
};

/** Sorts any error from sign-in into one the screen can explain. */
export function authErrorKind(error: unknown): AuthErrorKind {
  if (typeof error !== "object" || error === null) return "generic";
  const { code, name, cause } = error as {
    code?: unknown;
    name?: unknown;
    cause?: unknown;
  };
  if (typeof code === "string" && code in BY_CODE) return BY_CODE[code];
  if (typeof name === "string" && name in BY_NAME) return BY_NAME[name];
  // supabase-js wraps the browser's error; look inside once.
  if (cause && cause !== error) {
    const inner = authErrorKind(cause);
    if (inner !== "generic") return inner;
  }
  return "generic";
}

/** A one-time code as people type it: digits only, spaces and dashes dropped. */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, "");
}

/** Supabase sends 6-digit codes by default; projects can set up to 10. */
export function isPlausibleCode(code: string): boolean {
  return /^\d{6,10}$/.test(code);
}

/** True when two emails are the same address, ignoring case and spaces. */
export function sameEmail(a: string | undefined, b: string): boolean {
  return (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
}

/*
 * The sign-up and recovery email has a link in it (and, with a custom
 * template, a code). Following the link reloads the app, maybe in a new tab,
 * so where the person was in the flow is saved here and read back by
 * client/pages/auth/AuthCallbackPage.tsx. It holds no email.
 */

export type EmailFlow = {
  /** "claim" saves a temporary account with an email. */
  mode: "signUp" | "recover" | "claim";
  from: string;
};

const FLOW_KEY = "greenpath.emailFlow";
/** Supabase's email links last an hour by default. */
const FLOW_MAX_AGE_MS = 60 * 60 * 1000;

type FlowStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function saveEmailFlow(
  storage: FlowStorage,
  flow: EmailFlow,
  now = Date.now(),
) {
  try {
    storage.setItem(FLOW_KEY, JSON.stringify({ ...flow, at: now }));
  } catch {
    // Private browsing may refuse storage. The link still signs them in;
    // they just start from the passkey step.
  }
}

/** Reads the saved flow once, then forgets it. Null if none or too old. */
export function takeEmailFlow(
  storage: FlowStorage,
  now = Date.now(),
): EmailFlow | null {
  let raw: string | null;
  try {
    raw = storage.getItem(FLOW_KEY);
    storage.removeItem(FLOW_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<EmailFlow & { at: number }>;
    if (
      value.mode !== "signUp" &&
      value.mode !== "recover" &&
      value.mode !== "claim"
    ) {
      return null;
    }
    if (typeof value.at !== "number" || now - value.at > FLOW_MAX_AGE_MS) {
      return null;
    }
    // Only paths inside the app, never another site.
    const from =
      typeof value.from === "string" && /^\/(?!\/)/.test(value.from)
        ? value.from
        : "/";
    return { mode: value.mode, from };
  } catch {
    return null;
  }
}

/*
 * Which provider made a new passkey (Apple Passwords, Google Password
 * Manager, 1Password...): the AAGUID in its authenticator data. Supabase's
 * passkey list has no AAGUID, so it is read here, right after the browser
 * makes the passkey, and kept by the server (server/routes/passkeys.ts).
 */

/** The parts of a WebAuthn registration response (its JSON form) used here. */
export type RegistrationJSON = {
  response?: { attestationObject?: unknown; authenticatorData?: unknown };
};

/** The AAGUID of a new passkey, or null if the response has none. */
export function aaguidFromRegistration(
  credential: RegistrationJSON,
): string | null {
  try {
    const { authenticatorData, attestationObject } = credential.response ?? {};
    // Newer browsers give the authenticator data on its own; older ones
    // only inside the attestation object.
    const authData =
      typeof authenticatorData === "string"
        ? base64urlToBytes(authenticatorData)
        : typeof attestationObject === "string"
          ? authDataFromAttestation(base64urlToBytes(attestationObject))
          : null;
    return authData ? aaguidFromAuthData(authData) : null;
  } catch {
    // Something we can't read: the passkey still works, with a plain icon.
    return null;
  }
}

/**
 * The AAGUID from authenticator data: 32 bytes of the site's hash, a flags
 * byte, 4 of the counter, then the 16 bytes of the AAGUID, present when
 * the flags say a credential follows (AT, 0x40).
 */
export function aaguidFromAuthData(authData: Uint8Array): string | null {
  if (authData.length < 53 || (authData[32] & 0x40) === 0) return null;
  const hex = Array.from(authData.subarray(37, 53), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function base64urlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/**
 * The `authData` bytes of an attestation object: a CBOR map of `fmt`,
 * `attStmt` and `authData`. Reads just enough CBOR to find it.
 */
export function authDataFromAttestation(bytes: Uint8Array): Uint8Array | null {
  let at = 0;

  /** The next item's major type and its number (a length or a value). */
  function head(): { major: number; value: number } {
    if (at >= bytes.length) throw new Error("CBOR ends early");
    const first = bytes[at++];
    const major = first >> 5;
    const info = first & 0x1f;
    if (info < 24) return { major, value: info };
    const size = { 24: 1, 25: 2, 26: 4, 27: 8 }[info];
    if (!size) throw new Error("Indefinite or reserved CBOR length");
    if (at + size > bytes.length) throw new Error("CBOR ends early");
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + bytes[at++];
    return { major, value };
  }

  function bytesOf(length: number) {
    if (at + length > bytes.length) throw new Error("CBOR ends early");
    const out = bytes.subarray(at, at + length);
    at += length;
    return out;
  }

  function skip() {
    const { major, value } = head();
    if (major === 2 || major === 3) bytesOf(value);
    else if (major === 4) for (let i = 0; i < value; i++) skip();
    else if (major === 5) for (let i = 0; i < value * 2; i++) skip();
    else if (major === 6) skip();
    // 0, 1 and 7 (numbers and simple values) are all in the head.
  }

  const map = head();
  if (map.major !== 5) return null;
  for (let i = 0; i < map.value; i++) {
    const key = head();
    if (key.major === 3) {
      const name = new TextDecoder().decode(bytesOf(key.value));
      if (name === "authData") {
        const value = head();
        return value.major === 2 ? bytesOf(value.value) : null;
      }
    } else if (key.major === 2) {
      bytesOf(key.value);
    }
    skip();
  }
  return null;
}
