/**
 * The brand font, TheBasics (HaGilda), in Regular and Medium. Its files may
 * not be published and this repository is public, so one key, FONTS_KEY,
 * locks them: it is in your .env, and a runtime secret on the Cloudflare
 * Worker. The same scheme as ProductJam-Ex2.
 *
 *   fonts-source/              The full fonts. Not in git, never served.
 *   fonts-encrypted/           Encrypted copies of the full fonts, in git, so
 *                              any computer with the key can rebuild
 *                              everything.
 *   client/public/fonts/brand/ Encrypted WOFF2 files cut down to the
 *                              characters the app can show - in git, and
 *                              deployed as they are. The Worker unlocks one
 *                              each time a page asks for it
 *                              (server/routes/fonts.ts), so Cloudflare's
 *                              build never needs the key.
 *   mobile/assets/fonts/       The full fonts, unlocked for the phone app's
 *                              build, which embeds them (mobile/app.config.ts).
 *                              Not in git.
 *
 * Without the key the site falls back to IBM Plex, and a phone build to the
 * system font.
 *
 *   node scripts/fonts.mjs           Run by `npm run dev` and `npm run build`.
 *                                    With the key (or the full fonts), it
 *                                    remakes the cut-down fonts when the
 *                                    characters have changed - commit
 *                                    client/public/fonts/brand/ afterwards -
 *                                    and unlocks the phone's copies. Without
 *                                    them (as on Cloudflare) it does nothing.
 *   node scripts/fonts.mjs phone     Only the phone's copies: run by
 *                                    mobile/app.config.ts when they are
 *                                    missing.
 *   node scripts/fonts.mjs encrypt   After adding or changing a font in
 *                                    fonts-source/ (`npm run fonts:encrypt`).
 *                                    Makes a key first if .env has none.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import {
  appendFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import subsetFont from "subset-font";

/** The file names in fonts-source/; served lower-cased. */
const FONTS = ["TheBasics-Regular", "TheBasics-Medium"];
const SOURCE = new URL("../fonts-source/", import.meta.url);
const ENCRYPTED = new URL("../fonts-encrypted/", import.meta.url);
const SERVED = new URL("../client/public/fonts/brand/", import.meta.url);
const PHONE = new URL("../mobile/assets/fonts/", import.meta.url);
const ENV_FILE = new URL("../.env", import.meta.url);
/** Files whose text the fonts draw, beyond the scripts' whole alphabets. */
const TEXT_FROM = [
  new URL("../client/lib/i18n/strings.ts", import.meta.url),
  new URL("../shared/", import.meta.url),
];

// AES-256-GCM. Each encrypted file is: 12-byte IV, 16-byte tag, then data.
// server/routes/fonts.ts reads the same layout.
const IV_BYTES = 12;
const TAG_BYTES = 16;

function readKey() {
  const value = process.env.FONTS_KEY?.trim();
  if (!value) return null;
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) {
    throw new Error(
      "fonts: FONTS_KEY is not a valid key (it should be 44 characters ending in =). Copy it again from .env.",
    );
  }
  return key;
}

function lock(key, plain) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}

function unlock(key, blob, what) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    blob.subarray(0, IV_BYTES),
  );
  decipher.setAuthTag(blob.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  try {
    return Buffer.concat([
      decipher.update(blob.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]);
  } catch {
    throw new Error(
      `fonts: FONTS_KEY does not unlock ${what} - it is the wrong key, or the file was locked with another one.`,
    );
  }
}

const sourceFile = (name) => new URL(`${name}.otf`, SOURCE);
const servedFile = (name) => new URL(`${name.toLowerCase()}.woff2.enc`, SERVED);

async function encrypt() {
  let key = readKey();
  if (!key) {
    key = randomBytes(32);
    await appendFile(
      ENV_FILE,
      `\n# Unlocks the brand font (see scripts/fonts.mjs). Also a runtime secret on the Worker.\nFONTS_KEY=${key.toString("base64")}\n`,
    );
    console.log("fonts: made a new FONTS_KEY and added it to .env");
  }
  await mkdir(ENCRYPTED, { recursive: true });
  for (const name of FONTS) {
    await writeFile(
      new URL(`${name}.otf.enc`, ENCRYPTED),
      lock(key, await readFile(sourceFile(name))),
    );
    console.log(`fonts: encrypted ${name}.otf`);
  }
  // A new key means the served fonts need locking again too.
  await makeServedFonts(key, { force: true });
  await unlockForPhone(key);
}

/** The full font, from fonts-source/ or unlocked from fonts-encrypted/. */
async function fullFont(key, name) {
  if (existsSync(sourceFile(name))) return readFile(sourceFile(name));
  return unlock(
    key,
    await readFile(new URL(`${name}.otf.enc`, ENCRYPTED)),
    `${name}.otf.enc`,
  );
}

const range = (from, to) =>
  String.fromCodePoint(
    ...Array.from({ length: to - from + 1 }, (_, i) => from + i),
  );

/**
 * What the web font must draw. Street names, places and people's names come
 * from data, so every letter of the three scripts stays; beyond that, the
 * characters of the app's own text.
 */
async function charactersUsed() {
  let text =
    range(0x20, 0x7e) + // ASCII: Latin, digits, punctuation
    range(0xa0, 0xff) + // Latin-1: ·, «», accented names
    range(0x0590, 0x05ff) + // Hebrew, with points, maqaf, geresh
    range(0x0600, 0x06ff) + // Arabic, with its digits and marks
    range(0x2010, 0x2044) + // dashes, quotes, bullets, ellipsis
    "⁦⁧⁨⁩‎‏₪€°";
  for (const place of TEXT_FROM) {
    if (place.pathname.endsWith("/")) {
      for (const file of await readdir(place, { recursive: true })) {
        if (/\.ts$/.test(file))
          text += await readFile(new URL(file, place), "utf8");
      }
    } else {
      text += await readFile(place, "utf8");
    }
  }
  return [...new Set(text)]
    .filter((char) => char.codePointAt(0) >= 32)
    .sort()
    .join("");
}

async function makeServedFonts(key, { force = false } = {}) {
  await mkdir(SERVED, { recursive: true });
  const characters = await charactersUsed();
  for (const name of FONTS) {
    const woff2 = await subsetFont(await fullFont(key, name), characters, {
      targetFormat: "woff2",
    });
    // Locking uses a random IV, so the file would change on every run. Only
    // write it when the font inside is actually different.
    if (!force && existsSync(servedFile(name))) {
      const current = unlock(
        key,
        await readFile(servedFile(name)),
        servedFile(name).pathname.split("/").pop(),
      );
      if (current.equals(woff2)) continue;
    }
    await writeFile(servedFile(name), lock(key, woff2));
    console.log(
      `fonts: updated ${name.toLowerCase()}.woff2.enc - ${characters.length} characters, ${(woff2.length / 1024).toFixed(1)} KB. Commit client/public/fonts/brand/.`,
    );
  }
}

/** The phone embeds the full fonts; mobile/app.config.ts looks for them. */
async function unlockForPhone(key) {
  await mkdir(PHONE, { recursive: true });
  for (const name of FONTS) {
    const target = new URL(`${name}.otf`, PHONE);
    const font = await fullFont(key, name);
    if (existsSync(target) && (await readFile(target)).equals(font)) continue;
    await writeFile(target, font);
    console.log(`fonts: unlocked ${name}.otf for the phone app`);
  }
}

async function build() {
  const key = readKey();
  if (!key) {
    // Cloudflare's build and CI land here: they deploy the committed files
    // as they are.
    console.log(
      "fonts: no FONTS_KEY here, so using the committed fonts in client/public/fonts/brand/ as they are.",
    );
    return;
  }
  await makeServedFonts(key);
  await unlockForPhone(key);
}

/**
 * Only the phone's copies, for mobile/app.config.ts when a build starts
 * from mobile/ without `npm run dev` or `npm run build` here first.
 */
async function phone() {
  const key = readKey();
  if (key) await unlockForPhone(key);
}

if (process.argv[2] === "encrypt") {
  await encrypt();
} else if (process.argv[2] === "phone") {
  await phone();
} else {
  await build();
}
