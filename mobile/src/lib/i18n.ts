import {
  LANGUAGES,
  pickLanguage,
  type Direction,
  type Lang,
} from "@client/lib/i18n/languages";
import { resolveStrings } from "@client/lib/i18n/address";
import { STRINGS } from "@client/lib/i18n/strings";
import { getLocales } from "expo-localization";
import { ADDRESS } from "./address";

/*
 * The app's language and words. The words are the web app's
 * client/lib/i18n/strings.ts, imported by path, so both apps say the same
 * thing in Hebrew and Arabic (English is set aside for now: languages.ts).
 *
 * The language is the one iOS or Android gives this app: the phone's own, or
 * the one picked for GreenPath alone in the system Settings (Settings ›
 * GreenPath › Language). We speak the first of those we know, else Hebrew.
 * Changing it in Settings restarts the app, so these stay constant.
 */

export { LANGUAGES, type Lang } from "@client/lib/i18n/languages";

export const LANG: Lang = pickLanguage(
  null,
  getLocales().map((locale) => locale.languageTag),
);

export const DIRECTION: Direction = LANGUAGES[LANG].dir;

/**
 * The words in the current language: t.nav.map, t.route.go. The Hebrew and
 * Arabic strings are written with gender markers ("חפש/י/ו"), resolved in
 * the person's chosen form of address (./address.ts).
 */
export const t = resolveStrings(STRINGS[LANG], LANG, ADDRESS);

/** Fills "{name}" placeholders: fill("{count} trees", { count: 3 }). */
export function fill(
  template: string,
  values: Record<string, string | number>,
) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
