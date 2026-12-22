/*
 * The passkey providers' names and icons, by AAGUID, for the passkey list in
 * the settings (server/lib/passkeyProviders.ts). A snapshot of the community
 * list, https://github.com/passkeydeveloper/passkey-authenticator-aaguids,
 * into server/lib/passkeyProviders.json.
 *
 * The list is deprecated: from 6 January 2027 it serves an empty object, and
 * the repository is archived in July 2027. That is why the app keeps its own
 * snapshot instead of fetching it, and why this refuses to replace the
 * snapshot with a list that has (almost) nothing in it. After that, new
 * providers have to come from FIDO's Metadata Service instead.
 *
 *     node scripts/passkey-aaguids.ts
 */

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SOURCE =
  "https://raw.githubusercontent.com/passkeydeveloper/passkey-authenticator-aaguids/main/aaguid.json";
const OUT = fileURLToPath(
  new URL("../server/lib/passkeyProviders.json", import.meta.url),
);
/** Fewer than this means the list was emptied, not that providers left. */
const MIN_ENTRIES = 30;

const AAGUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Only SVG as a data URI: shown in an <img>, an SVG runs no script.
const ICON = /^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/;

type Entry = { name?: unknown; icon_light?: unknown; icon_dark?: unknown };
type Provider = { name: string; light?: string; dark?: string };

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`${SOURCE}: ${response.status}`);
const list = (await response.json()) as Record<string, Entry>;

const providers: Record<string, Provider> = {};
for (const [key, entry] of Object.entries(list)) {
  const aaguid = key.toLowerCase();
  if (!AAGUID.test(aaguid) || typeof entry.name !== "string") continue;
  const name = entry.name.trim();
  if (!name) continue;
  const icon = (value: unknown) =>
    typeof value === "string" && ICON.test(value) ? value : undefined;
  providers[aaguid] = {
    name,
    light: icon(entry.icon_light),
    dark: icon(entry.icon_dark),
  };
}

const count = Object.keys(providers).length;
if (count < MIN_ENTRIES) {
  throw new Error(
    `Only ${count} providers in the list: it has probably been retired. ` +
      "Keeping the snapshot as it is.",
  );
}

const sorted = Object.fromEntries(
  Object.entries(providers).sort(([a], [b]) => a.localeCompare(b)),
);
writeFileSync(OUT, JSON.stringify(sorted, null, 1) + "\n");
console.log(`${count} passkey providers into ${OUT}`);
