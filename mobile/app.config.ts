import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";

/*
 * app.json, plus the brand font when this computer has it.
 *
 * TheBasics may not be published, and the repository is public, so only
 * encrypted copies are in it. With FONTS_KEY in the root .env (or the
 * environment), they are unlocked into assets/fonts/ (scripts/fonts.mjs):
 * by `npm run dev` or `npm run build` at the root, or here, when a build
 * starts from mobile/ without them. When they are there, the build embeds
 * them and the app draws its text in them (src/theme/type.tsx).
 *
 * Without them a debug build uses the system font. A release build stops
 * instead, since a store build in the system font is easy to miss.
 * ALLOW_SYSTEM_FONT=1 lets one through on purpose.
 */
const FONTS = ["TheBasics-Regular.otf", "TheBasics-Medium.otf"].map(
  (file) => `./assets/fonts/${file}`,
);

const haveFonts = () =>
  FONTS.every((file) => existsSync(join(__dirname, file)));

/** Unlocks the phone's fonts if a key is at hand; quiet without one. */
function unlockFonts() {
  const root = join(__dirname, "..");
  try {
    execFileSync(
      process.execPath,
      ["--env-file-if-exists=.env", "scripts/fonts.mjs", "phone"],
      { cwd: root, stdio: "inherit" },
    );
  } catch {
    // A wrong key says so above; the release check below still applies.
  }
}

/**
 * A build for the stores: Xcode's Release configuration (the build phases
 * that read this config run with it), or a production JS bundle (Gradle's
 * release bundle, `expo export`).
 */
const releaseBuild = () =>
  process.env.CONFIGURATION === "Release" ||
  process.env.NODE_ENV === "production";

export default ({ config }: ConfigContext): ExpoConfig => {
  if (!haveFonts()) unlockFonts();
  const brandFont = haveFonts();
  if (!brandFont && releaseBuild() && process.env.ALLOW_SYSTEM_FONT !== "1") {
    throw new Error(
      "TheBasics is not in mobile/assets/fonts/, so this release build would " +
        "draw its text in the system font. Put FONTS_KEY in the root .env and " +
        "build again, or set ALLOW_SYSTEM_FONT=1 to build without it.",
    );
  }
  return {
    ...config,
    name: config.name ?? "GreenPath",
    slug: config.slug ?? "greenpath",
    plugins: [
      ...(config.plugins ?? []),
      ...(brandFont
        ? [["expo-font", { fonts: FONTS }] as [string, unknown]]
        : []),
    ],
    extra: { ...config.extra, brandFont },
  };
};
