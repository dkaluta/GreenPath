import type { Address } from "@shared/schemas/profile";

/*
 * Gender forms for Arabic, in the spirit of Ivrita (which is Hebrew only).
 * We found no library for this. Twitter's "Arabic (Feminine)" and Android 14's
 * grammatical inflection keep a separate copy of every string per gender;
 * here each string is written once, with markers, like the Hebrew.
 *
 * Three markers, each giving the masculine, feminine and plural forms:
 *
 *   [m|f|p]       any three forms:   [اختر|اختاري|اختاروا]
 *   word/F/P      suffixes:          ابحث/ي/وا   تبحث/ين/ون
 *                 (m = word, f = word+F, p = word+P)
 *   word(P)       plural suffix only, for pronouns and past verbs, which are
 *                 spelled the same for "you" (m) and "you" (f) without
 *                 vowel marks:       موقعك(م)   وصلت(م)   أنت(م)
 *
 * Use [m|f|p] for anything irregular: hollow and weak verbs (اختر،
 * تخطَّ، املأ), object pronouns on verbs (فعّله/فعّليه/فعّلوه), and
 * adjectives (متصل/متصلة/متصلون).
 */

// An Arabic letter, or a vowel mark on one.
const L = "(?:[\\u0621-\\u064A\\u0640]|\\p{M})";
const WORD = `${L}+`;
const NOT_AFTER_LETTER = `(?<!${L})`;
const NOT_BEFORE_LETTER = `(?!${L})`;

const TRIPLE = /\[([^[\]|]*)\|([^[\]|]*)\|([^[\]|]*)\]/g;
const SUFFIXES = new RegExp(
  `${NOT_AFTER_LETTER}(${WORD})/(${WORD})/(${WORD})${NOT_BEFORE_LETTER}`,
  "gu",
);
const PLURAL_SUFFIX = new RegExp(
  `${NOT_AFTER_LETTER}(${WORD})\\((${WORD})\\)${NOT_BEFORE_LETTER}`,
  "gu",
);

const pick = (address: Address, m: string, f: string, p: string) =>
  address === "masculine" ? m : address === "feminine" ? f : p;

/** One Arabic string in the masculine, feminine or plural. */
export function genderizeArabic(text: string, address: Address): string {
  return text
    .replace(TRIPLE, (_, m: string, f: string, p: string) =>
      pick(address, m, f, p),
    )
    .replace(SUFFIXES, (_, word: string, f: string, p: string) =>
      pick(address, word, word + f, word + p),
    )
    .replace(PLURAL_SUFFIX, (_, word: string, p: string) =>
      pick(address, word, word, word + p),
    );
}
