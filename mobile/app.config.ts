import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";

/*
 * app.json, plus the brand font when this computer has it.
 *
 * TheBasics may not be published, and the repository is public, so only
 * encrypted copies are in it. `npm run dev` or `npm run build` at the root,
 * with FONTS_KEY in .env, unlocks them into assets/fonts/ (scripts/fonts.mjs).
 * When they are there, the build embeds them and the app draws its text in
 * them (src/theme/type.tsx); a build without them uses the system font.
 */
const FONTS = ["TheBasics-Regular.otf", "TheBasics-Medium.otf"].map(
  (file) => `./assets/fonts/${file}`,
);

export default ({ config }: ConfigContext): ExpoConfig => {
  const brandFont = FONTS.every((file) => existsSync(join(__dirname, file)));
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
