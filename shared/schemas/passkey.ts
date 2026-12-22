import { z } from "zod";

/*
 * Who made each passkey: Apple Passwords, Google Password Manager,
 * 1Password... worked out from the authenticator's AAGUID when the passkey
 * is added, and shown with its icon in the settings. Supabase keeps the
 * passkeys themselves (their ids, names and dates); the AAGUID is ours, in
 * public.passkey_providers.
 */

/** A UUID in any case, as AAGUIDs and Supabase's passkey ids are written. */
export const uuidSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "Not a UUID",
  )
  .transform((value) => value.toLowerCase());

/** The body of POST /api/passkeys/:id. */
export const passkeyAaguidSchema = z.object({ aaguid: uuidSchema });

/** A provider's name, and its icon for light and dark backgrounds. */
export type PasskeyProvider = {
  name: string;
  /** SVG data URIs; either may be missing. */
  iconLight?: string;
  iconDark?: string;
};

/** One item of GET /api/passkeys: what we know about one passkey. */
export type PasskeyProviderItem = {
  passkeyId: string;
  /** Null when the AAGUID is all zeros or not in the list. */
  provider: PasskeyProvider | null;
};
