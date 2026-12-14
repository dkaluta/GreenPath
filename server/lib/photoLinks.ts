import type { Bindings } from "../env";

/*
 * Links to the photos of approved reports, for the export to יער עירוני
 * דיגיטלי (lib/treeExport.ts). A volunteer can open one from a spreadsheet,
 * with no login and no key, until it expires; GET /api/photos/:id
 * (routes/photos.ts) checks it, and serves the photo without its metadata.
 *
 * A link is the report's id and when it expires, signed with HMAC-SHA256 by
 * a key made from the server's secret key, so only this server can make
 * one, and changing the secret key ends every link.
 */

/** How long an exported photo link works. */
export const PHOTO_LINK_TTL_SECONDS = 30 * 24 * 60 * 60;

const encoder = new TextEncoder();

async function signingKey(env: Pick<Bindings, "SUPABASE_SECRET_KEY">) {
  const secret = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`greenpath photo links\n${env.SUPABASE_SECRET_KEY}`),
  );
  return crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

const message = (id: string, expires: number) =>
  encoder.encode(`${id}\n${expires}`);

const toHex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

function fromHex(hex: string): Uint8Array | null {
  if (!/^(?:[0-9a-f]{2})+$/.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/** Makes the signer once, for a whole export. */
export async function photoLinkSigner(
  env: Pick<Bindings, "SUPABASE_SECRET_KEY">,
  origin: string,
  now = Date.now(),
) {
  const key = await signingKey(env);
  const expires = Math.floor(now / 1000) + PHOTO_LINK_TTL_SECONDS;
  return async (id: string) => {
    const sig = toHex(
      await crypto.subtle.sign("HMAC", key, message(id, expires)),
    );
    const url = new URL(`/api/photos/${encodeURIComponent(id)}`, origin);
    url.searchParams.set("expires", String(expires));
    url.searchParams.set("sig", sig);
    return url.toString();
  };
}

/** True when the link was made by this server and has not expired. */
export async function photoLinkValid(
  env: Pick<Bindings, "SUPABASE_SECRET_KEY">,
  id: string,
  expires: number,
  sig: string,
  now = Date.now(),
) {
  if (!env.SUPABASE_SECRET_KEY) return false;
  if (!Number.isInteger(expires) || expires * 1000 < now) return false;
  const bytes = fromHex(sig);
  if (!bytes) return false;
  // verify() compares in constant time.
  return crypto.subtle.verify(
    "HMAC",
    await signingKey(env),
    bytes,
    message(id, expires),
  );
}
