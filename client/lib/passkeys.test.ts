import { describe, expect, it } from "vitest";
import {
  aaguidFromAuthData,
  aaguidFromRegistration,
  authErrorKind,
  cleanCode,
  isPlausibleCode,
  passkeySupport,
  sameEmail,
  saveEmailFlow,
  takeEmailFlow,
} from "./passkeys";

class FakePublicKeyCredential {}

describe("passkeySupport", () => {
  it("is supported with WebAuthn on a secure page", () => {
    expect(
      passkeySupport({
        isSecureContext: true,
        PublicKeyCredential: FakePublicKeyCredential,
        navigator: { credentials: {} },
      }),
    ).toBe("supported");
  });

  it("says insecure on a plain-http page", () => {
    expect(
      passkeySupport({
        isSecureContext: false,
        navigator: { credentials: {} },
      }),
    ).toBe("insecure");
  });

  it("says unsupported when the browser has no WebAuthn", () => {
    expect(
      passkeySupport({ isSecureContext: true, navigator: { credentials: {} } }),
    ).toBe("unsupported");
    expect(
      passkeySupport({
        isSecureContext: true,
        PublicKeyCredential: FakePublicKeyCredential,
        navigator: {},
      }),
    ).toBe("unsupported");
  });
});

describe("authErrorKind", () => {
  it.each([
    [{ code: "ERROR_CEREMONY_ABORTED" }, "cancelled"],
    [{ name: "NotAllowedError" }, "cancelled"],
    [{ code: "webauthn_credential_not_found" }, "unknownPasskey"],
    [{ code: "webauthn_credential_exists" }, "alreadyRegistered"],
    [
      { code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" },
      "alreadyRegistered",
    ],
    [{ code: "webauthn_challenge_expired" }, "expired"],
    [{ code: "webauthn_verification_failed" }, "verificationFailed"],
    [{ code: "passkey_disabled" }, "passkeysOff"],
    [{ code: "ERROR_INVALID_RP_ID" }, "wrongSite"],
    [{ code: "otp_expired" }, "badCode"],
    [{ code: "email_address_invalid" }, "badEmail"],
    [{ code: "over_email_send_rate_limit" }, "tooManyTries"],
    [{ code: "wrong_account" }, "wrongAccount"],
    [{ code: "too_many_passkeys" }, "tooManyPasskeys"],
  ])("sorts %o as %s", (error, kind) => {
    expect(authErrorKind(error)).toBe(kind);
  });

  it("looks inside a wrapped browser error", () => {
    expect(
      authErrorKind({
        code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
        cause: { name: "NotAllowedError" },
      }),
    ).toBe("cancelled");
  });

  it.each([null, undefined, "oops", 42, new Error("boom"), { code: "nope" }])(
    "falls back to generic for %o",
    (error) => {
      expect(authErrorKind(error)).toBe("generic");
    },
  );

  it("does not loop on an error that is its own cause", () => {
    const error: { code: string; cause?: unknown } = { code: "x" };
    error.cause = error;
    expect(authErrorKind(error)).toBe("generic");
  });
});

describe("one-time codes", () => {
  it("keeps only digits", () => {
    expect(cleanCode(" 123-456 ")).toBe("123456");
    expect(cleanCode("١٢٣")).toBe("");
  });

  it("accepts 6 to 10 digits", () => {
    expect(isPlausibleCode("123456")).toBe(true);
    expect(isPlausibleCode("1234567890")).toBe(true);
    expect(isPlausibleCode("12345")).toBe(false);
    expect(isPlausibleCode("12345678901")).toBe(false);
  });
});

describe("sameEmail", () => {
  it("ignores case and surrounding spaces", () => {
    expect(sameEmail("Dana@Example.com", " dana@example.com ")).toBe(true);
  });
  it("tells different addresses apart", () => {
    expect(sameEmail("dana@example.com", "dan@example.com")).toBe(false);
    expect(sameEmail(undefined, "dana@example.com")).toBe(false);
  });
});

describe("email flow storage", () => {
  function memoryStorage() {
    const items = new Map<string, string>();
    return {
      items,
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    };
  }

  it("reads back what was saved, once", () => {
    const storage = memoryStorage();
    saveEmailFlow(storage, { mode: "signUp", from: "/garden" }, 1000);
    expect(takeEmailFlow(storage, 2000)).toEqual({
      mode: "signUp",
      from: "/garden",
    });
    expect(takeEmailFlow(storage, 2000)).toBeNull();
  });

  it("forgets a flow older than an hour", () => {
    const storage = memoryStorage();
    saveEmailFlow(storage, { mode: "recover", from: "/" }, 0);
    expect(takeEmailFlow(storage, 61 * 60 * 1000)).toBeNull();
  });

  it("never sends the person to another site", () => {
    const storage = memoryStorage();
    saveEmailFlow(storage, { mode: "recover", from: "//evil.example" }, 0);
    expect(takeEmailFlow(storage, 0)?.from).toBe("/");
  });

  it("ignores junk", () => {
    const storage = memoryStorage();
    storage.setItem("greenpath.emailFlow", "{not json");
    expect(takeEmailFlow(storage)).toBeNull();
    storage.setItem("greenpath.emailFlow", JSON.stringify({ mode: "x" }));
    expect(takeEmailFlow(storage)).toBeNull();
  });

  it("copes with storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {},
    };
    expect(() =>
      saveEmailFlow(broken, { mode: "signUp", from: "/" }),
    ).not.toThrow();
    expect(takeEmailFlow(broken)).toBeNull();
  });
});

describe("aaguidFromRegistration", () => {
  const APPLE = "fbfc3007-154e-4ecc-8c0b-6e020557d7bd";

  /** Authenticator data: rpIdHash, flags, counter, AAGUID, then more. */
  function authData(aaguid: string, flags = 0x45) {
    const bytes = new Uint8Array(32 + 1 + 4 + 16 + 4);
    bytes[32] = flags;
    const hex = aaguid.replace(/-/g, "");
    for (let i = 0; i < 16; i++) {
      bytes[37 + i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }

  const text = (s: string) => {
    const b = new TextEncoder().encode(s);
    return [0x60 | b.length, ...b];
  };
  const byteString = (b: Uint8Array) => [0x58, b.length, ...b];

  /** {"fmt": "none", "attStmt": {}, "authData": <bytes>}, as CBOR. */
  function attestation(data: Uint8Array, statement = [0xa0]) {
    return new Uint8Array([
      0xa3,
      ...text("fmt"),
      ...text("none"),
      ...text("attStmt"),
      ...statement,
      ...text("authData"),
      ...byteString(data),
    ]);
  }

  const b64url = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

  it("reads the AAGUID from the authenticator data", () => {
    expect(
      aaguidFromRegistration({
        response: { authenticatorData: b64url(authData(APPLE)) },
      }),
    ).toBe(APPLE);
  });

  it("reads it from the attestation object when that is all there is", () => {
    expect(
      aaguidFromRegistration({
        response: { attestationObject: b64url(attestation(authData(APPLE))) },
      }),
    ).toBe(APPLE);
  });

  it("skips an attestation statement with arrays, bytes and numbers", () => {
    // {"alg": -7, "sig": h'0102', "x5c": [h'03']}
    const statement = [
      0xa3,
      ...text("alg"),
      0x26,
      ...text("sig"),
      0x42,
      1,
      2,
      ...text("x5c"),
      0x81,
      0x41,
      3,
    ];
    expect(
      aaguidFromRegistration({
        response: {
          attestationObject: b64url(attestation(authData(APPLE), statement)),
        },
      }),
    ).toBe(APPLE);
  });

  it("is null without attested credential data, or with nothing readable", () => {
    expect(
      aaguidFromRegistration({
        response: { authenticatorData: b64url(authData(APPLE, 0x05)) },
      }),
    ).toBeNull();
    expect(
      aaguidFromRegistration({ response: { attestationObject: "AAAA" } }),
    ).toBeNull();
    expect(aaguidFromRegistration({})).toBeNull();
  });

  it("gives an all-zero AAGUID as it is: the server treats it as unknown", () => {
    const zero = "00000000-0000-0000-0000-000000000000";
    expect(aaguidFromAuthData(authData(zero))).toBe(zero);
  });
});
