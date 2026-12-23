import type { PushSubscriptionJSON } from "@shared/schemas/walkAlert";

/*
 * Web Push from a Worker, on WebCrypto alone (Node's web-push package does
 * not run on Workers): the payload encrypted for the browser as RFC 8291
 * says (aes128gcm, RFC 8188), and the request signed with the server's
 * VAPID key (RFC 8292).
 *
 * The VAPID key pair is two secrets: VAPID_PUBLIC_KEY, the 65-byte public
 * key, and VAPID_PRIVATE_KEY, the 32-byte private one, both base64url.
 * `node scripts/vapid-keys.ts` makes a pair.
 */

export type VapidKeys = {
  publicKey: string;
  privateKey: string;
  /** Who runs the server, for the push services: a mailto: or https: URL. */
  subject: string;
};

const encoder = new TextEncoder();

/** Sends `payload` to `subscription`. Returns the push service's status. */
export async function sendPush(
  subscription: PushSubscriptionJSON,
  payload: string,
  vapid: VapidKeys,
  { ttl = 60, urgency = "high" }: { ttl?: number; urgency?: string } = {},
): Promise<number> {
  const body = await encryptPayload(
    encoder.encode(payload),
    fromBase64Url(subscription.keys.p256dh),
    fromBase64Url(subscription.keys.auth),
  );
  const audience = new URL(subscription.endpoint).origin;
  const jwt = await vapidJwt(audience, vapid);
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttl),
      Urgency: urgency,
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
    },
    body,
  });
  return response.status;
}

/** The VAPID JWT for one push service (`audience`), good for 12 hours. */
export async function vapidJwt(
  audience: string,
  { publicKey, privateKey, subject }: VapidKeys,
  now = Date.now(),
): Promise<string> {
  const header = toBase64Url(
    encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })),
  );
  const claims = toBase64Url(
    encoder.encode(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(now / 1000) + 12 * 60 * 60,
        sub: subject,
      }),
    ),
  );
  const key = await importVapidPrivateKey(publicKey, privateKey);
  const unsigned = `${header}.${claims}`;
  // WebCrypto signs ECDSA as r || s, which is what a JWS wants.
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    encoder.encode(unsigned),
  );
  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
}

function importVapidPrivateKey(publicKey: string, privateKey: string) {
  const point = fromBase64Url(publicKey);
  if (point.length !== 65 || point[0] !== 4)
    throw new Error("VAPID_PUBLIC_KEY is not an uncompressed P-256 key");
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: toBase64Url(point.slice(1, 33)),
      y: toBase64Url(point.slice(33, 65)),
      d: privateKey,
      ext: false,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
}

/**
 * ECDH with the other side's key. The Workers types call the field
 * `$public`, but the runtime (and Node, for the tests) reads `public`.
 */
export function ecdh(key: CryptoKey) {
  return {
    name: "ECDH",
    public: key,
  } as unknown as SubtleCryptoDeriveKeyAlgorithm;
}

/** One record, as big as the push services allow: 4 KB less overhead. */
const RECORD_SIZE = 4096;

/**
 * The payload encrypted for the browser whose keys are `receiverKey` (its
 * p256dh) and `authSecret` (its auth), as one aes128gcm record (RFC 8291).
 * `sender` and `salt` are for tests; left out, fresh ones each time.
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  receiverKey: Uint8Array,
  authSecret: Uint8Array,
  sender?: CryptoKeyPair,
  salt: Uint8Array = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Uint8Array> {
  const ephemeral =
    sender ??
    ((await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveBits"],
    )) as CryptoKeyPair);
  const senderKey = new Uint8Array(
    (await crypto.subtle.exportKey("raw", ephemeral.publicKey)) as ArrayBuffer,
  );
  const receiver = await crypto.subtle.importKey(
    "raw",
    receiverKey,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(ecdh(receiver), ephemeral.privateKey, 256),
  );
  const { key, nonce } = await contentKeys(
    shared,
    authSecret,
    receiverKey,
    senderKey,
    salt,
  );
  // The last (and only) record ends with a 2, and no padding.
  const padded = concat(plaintext, new Uint8Array([2]));
  if (padded.length + 16 > RECORD_SIZE - 86)
    throw new Error("The push payload is too long");
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]),
      padded,
    ),
  );
  const head = new Uint8Array(16 + 4 + 1);
  head.set(salt, 0);
  new DataView(head.buffer).setUint32(16, RECORD_SIZE);
  head[20] = senderKey.length;
  return concat(head, senderKey, sealed);
}

/** The content key and nonce both sides derive (RFC 8291, section 3.4). */
export async function contentKeys(
  shared: Uint8Array,
  authSecret: Uint8Array,
  receiverKey: Uint8Array,
  senderKey: Uint8Array,
  salt: Uint8Array,
) {
  const keyInfo = concat(
    encoder.encode("WebPush: info\0"),
    receiverKey,
    senderKey,
  );
  const ikm = await hkdf(authSecret, shared, keyInfo, 32);
  const key = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: aes128gcm\0"),
    16,
  );
  const nonce = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: nonce\0"),
    12,
  );
  return { key, nonce };
}

async function hkdf(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number,
) {
  const base = await crypto.subtle.importKey("raw", ikm, "HKDF", false, [
    "deriveBits",
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      base,
      length * 8,
    ),
  );
}

function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
