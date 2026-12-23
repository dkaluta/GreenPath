/*
 * Makes a VAPID key pair for the walk's lock-screen alerts
 * (server/lib/webPush.ts). Run once:
 *
 *     node scripts/vapid-keys.ts
 *
 * then put the two lines in .env (for `npm run dev`) and add them as
 * Secrets in Cloudflare (`npx wrangler secret put VAPID_PUBLIC_KEY`, and
 * the same for VAPID_PRIVATE_KEY). A new pair makes every browser's
 * subscription stale; they subscribe again at their next walk.
 */

const pair = (await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;
const raw = new Uint8Array(
  await crypto.subtle.exportKey("raw", pair.publicKey),
);
const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
const base64url = (bytes: Uint8Array) =>
  Buffer.from(bytes).toString("base64url");

console.log(`VAPID_PUBLIC_KEY=${base64url(raw)}`);
console.log(`VAPID_PRIVATE_KEY=${d}`);
