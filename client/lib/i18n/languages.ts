/**
 * The languages the app speaks. Hebrew is the default; Arabic is first
 * class too. See "Right-to-left languages are first class" in
 * docs/00-product.markdown.
 *
 * English is set aside for now: its layouts need work. Its words stay in
 * strings.ts, kept whole by the typecheck, so offering it again is adding
 * "en" back to OFFERED.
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

/** The languages offered: picked from the browser or phone, and in settings. */
export const OFFERED: readonly Lang[] = ["he", "ar"];

export const DEFAULT_LANG: Lang = "he";

/** The key the chosen language is saved under in localStorage. */
export const LANG_STORAGE_KEY = "greenpath.lang";

/** Whether `value` is a language on offer now. */
export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (OFFERED as string[]).includes(value);
}

/**
 * Which language to show: the one the person picked, else the first of
 * their browser's languages we offer ("ar-EG" counts as "ar"), else Hebrew.
 * English, saved from before or asked for, is Hebrew for now.
 */
export function pickLanguage(
  saved: string | null,
  browserLanguages: readonly string[],
): Lang {
  if (isLang(saved)) return saved;
  for (const tag of browserLanguages) {
    const base = tag.toLowerCase().split("-")[0];
    // "iw" is the old code for Hebrew, still sent by some Android browsers.
    const lang = base === "iw" ? "he" : base;
    if (isLang(lang)) return lang;
  }
  return DEFAULT_LANG;
}
