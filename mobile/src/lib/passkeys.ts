import { aaguidFromRegistration } from "@client/lib/passkeys";
import * as Passkeys from "react-native-passkeys";
import { savePasskeyProvider } from "./api";
import { supabase } from "./supabase";

/*
 * Supabase's passkey ceremony with the phone's own passkeys. Supabase's
 * signInWithPasskey() needs a browser's navigator.credentials, so the app
 * uses its two-step API around the system passkey sheet instead: Supabase
 * makes the challenge, iOS signs it (any passkey for Supabase's relying
 * party, greenpath.org.il, including ones made on the web, through the
 * app's Associated Domains in app.json, which must list that domain),
 * and Supabase checks it. The options and answers are WebAuthn JSON on
 * both sides.
 */

/** The system sheet was closed without a passkey: the web calls this NotAllowedError. */
function cancelled() {
  const error = new Error("No passkey was chosen.");
  error.name = "NotAllowedError";
  return error;
}

/** Signs in with a passkey; Supabase keeps the session. */
export async function signInWithPasskey() {
  const start = await supabase.auth.passkey.startAuthentication();
  if (start.error) throw start.error;
  const credential = await Passkeys.get(
    start.data.options as Parameters<typeof Passkeys.get>[0],
  );
  if (!credential) throw cancelled();
  const verified = await supabase.auth.passkey.verifyAuthentication({
    challengeId: start.data.challenge_id,
    credential: credential as never,
  });
  if (verified.error) throw verified.error;
  return verified.data;
}

/** Makes a passkey on this phone for the signed-in person. */
export async function registerPasskey() {
  const start = await supabase.auth.passkey.startRegistration();
  if (start.error) throw start.error;
  const credential = await Passkeys.create(
    start.data.options as Parameters<typeof Passkeys.create>[0],
  );
  if (!credential) throw cancelled();
  const verified = await supabase.auth.passkey.verifyRegistration({
    challengeId: start.data.challenge_id,
    credential: credential as never,
  });
  if (verified.error) throw verified.error;
  // Which provider made it, for the passkey list. Best effort: the passkey
  // works without it, with a plain key icon.
  const aaguid = aaguidFromRegistration(credential);
  if (aaguid) {
    await savePasskeyProvider(verified.data.id, aaguid).catch(
      (error: unknown) =>
        console.error("Could not save the passkey's provider:", error),
    );
  }
}
