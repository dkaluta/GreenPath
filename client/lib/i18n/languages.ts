/**
 * The languages the app speaks. Hebrew is the default; Arabic is first
 * class too. See "Right-to-left languages are first class" in
 * docs/00-product.markdown.
 *
 * On the web, English is set aside for now: its layouts need work. Its
 * words stay in strings.ts, kept whole by the typecheck (the phone apps
 * still speak it), so offering it again is adding "en" back to OFFERED.
 *
 * No browser APIs in this file, so the rule for picking a language can be
 * tested on its own.
 */

export const LANGUAGES = {
  he: { name: "עברית", dir: "rtl" },
  ar: { name: "العربية", dir: "rtl" },
  en: { name: "English", dir: "ltr" },
} as const;

export type Lang = keyof typeof LANGUAGES;
export type Direction = (typeof LANGUAGES)[Lang]["dir"];

/** Every language the words are written in. */
export const ALL_LANGS = Object.keys(LANGUAGES) as Lang[];

/** The languages the web offers: picked from the browser, and in settings. */
export const OFFERED: readonly Lang[] = ["he", "ar"];

export const DEFAULT_LANG: Lang = "he";

/** The key the chosen language is saved under in localStorage. */
export const LANG_STORAGE_KEY = "greenpath.lang";

/** Whether `value` is one of `offered` (every language, unless given). */
export function isLang(
  value: unknown,
  offered: readonly Lang[] = ALL_LANGS,
): value is Lang {
  return typeof value === "string" && (offered as string[]).includes(value);
}

/**
 * Which language to show: the one the person picked, else the first of
 * their browser's languages we offer ("ar-EG" counts as "ar"), else Hebrew.
 * A language not in `offered` (English on the web, for now), saved from
 * before or asked for, is passed over.
 */
export function pickLanguage(
  saved: string | null,
  browserLanguages: readonly string[],
  offered: readonly Lang[] = ALL_LANGS,
): Lang {
  if (isLang(saved, offered)) return saved;
  for (const tag of browserLanguages) {
    const base = tag.toLowerCase().split("-")[0];
    // "iw" is the old code for Hebrew, still sent by some Android browsers.
    const lang = base === "iw" ? "he" : base;
    if (isLang(lang, offered)) return lang;
  }
  return DEFAULT_LANG;
}
