import { ADDRESSES, type Address } from "@shared/schemas/profile";
import { FEMALE, genderize, MALE, NEUTRAL } from "ivrita/src/ivrita.js";
import { genderizeArabic } from "./arabic";
import type { Lang } from "./languages";

/*
 * How the app speaks to the person in Hebrew and Arabic: in the plural
 * ("חפשו", "ابحثوا"), the default, or in the feminine or masculine singular.
 * They pick it in the app menu. English has no such forms.
 *
 * Strings that address the reader are written once with gender markers:
 *
 * - Hebrew uses Ivrita's notation (https://github.com/AlefAlefAlef/ivrita),
 *   resolved by Ivrita itself: "חפש/י/ו" → חפש, חפשי, חפשו; "שלך(ם)" →
 *   שלך, שלך, שלכם; "[אתה|את|אתם]" for anything else. Ivrita's neutral
 *   form is the third one, which here is the plural.
 * - Arabic uses the same idea with its own small resolver: see ./arabic.ts.
 *
 * No browser APIs in this file, so it can be tested on its own.
 */

export { ADDRESSES, type Address };

export const DEFAULT_ADDRESS: Address = "plural";

/** The key the choice is saved under in localStorage. */
export const ADDRESS_STORAGE_KEY = "greenpath.address";

export function isAddress(value: unknown): value is Address {
  return (
    typeof value === "string" &&
    (ADDRESSES as readonly string[]).includes(value)
  );
}

const IVRITA = {
  plural: NEUTRAL,
  feminine: FEMALE,
  masculine: MALE,
} as const;

/** One string in the chosen form. */
export function resolveText(text: string, lang: Lang, address: Address) {
  if (lang === "he") {
    // Ivrita leaves text in braces alone, and drops the braces. Our
    // placeholders ({count}) need theirs, so give it a second pair.
    const guarded = text.replace(/\{(\w+)\}/g, "{{$1}}");
    return genderize(guarded, IVRITA[address]);
  }
  if (lang === "ar") return genderizeArabic(text, address);
  return text;
}

/** Every string in a nested object of strings, in the chosen form. */
export function resolveStrings<T>(strings: T, lang: Lang, address: Address): T {
  if (typeof strings === "string") {
    return resolveText(strings, lang, address) as T;
  }
  if (Array.isArray(strings)) {
    return strings.map((value) => resolveStrings(value, lang, address)) as T;
  }
  if (strings && typeof strings === "object") {
    return Object.fromEntries(
      Object.entries(strings).map(([key, value]) => [
        key,
        resolveStrings(value, lang, address),
      ]),
    ) as T;
  }
  return strings;
}
