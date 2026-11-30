import { describe, expect, it } from "vitest";
import { ADDRESSES, isAddress, resolveStrings, resolveText } from "./address";
import { genderizeArabic } from "./arabic";
import { LANGUAGES, type Lang } from "./languages";
import { STRINGS } from "./strings";

/** masculine, feminine, plural */
function forms(text: string, lang: Lang) {
  return (["masculine", "feminine", "plural"] as const).map((address) =>
    resolveText(text, lang, address),
  );
}

describe("Hebrew, with Ivrita", () => {
  it("resolves imperatives", () => {
    expect(forms("חפש/י/ו רחוב", "he")).toEqual([
      "חפש רחוב",
      "חפשי רחוב",
      "חפשו רחוב",
    ]);
    expect(forms("צלם/י/ו", "he")).toEqual(["צלם", "צלמי", "צלמו"]);
    expect(forms("נסה/י/ו שוב", "he")).toEqual([
      "נסה שוב",
      "נסי שוב",
      "נסו שוב",
    ]);
    expect(forms("עצור/י/ו", "he")).toEqual(["עצור", "עצרי", "עצרו"]);
    expect(forms("הקל(י)ד/י/ו", "he")).toEqual(["הקלד", "הקלידי", "הקלידו"]);
  });

  it("resolves pronoun suffixes and free forms", () => {
    expect(forms("המיקום שלך(ם)", "he")).toEqual([
      "המיקום שלך",
      "המיקום שלך",
      "המיקום שלכם",
    ]);
    expect(forms("[אתה|את|אתם] כאן", "he")).toEqual([
      "אתה כאן",
      "את כאן",
      "אתם כאן",
    ]);
  });

  it("keeps placeholders and plain text", () => {
    expect(forms("צלם/י/ו {goal} עצים", "he")[1]).toBe("צלמי {goal} עצים");
    expect(forms("דרגה {level} · {rank}", "he")).toEqual(
      Array(3).fill("דרגה {level} · {rank}"),
    );
    expect(forms("{done}/{goal}", "he")[0]).toBe("{done}/{goal}");
  });
});

describe("Arabic", () => {
  it("resolves suffixes", () => {
    expect(forms("ابحث/ي/وا عن شارع", "ar")).toEqual([
      "ابحث عن شارع",
      "ابحثي عن شارع",
      "ابحثوا عن شارع",
    ]);
    expect(forms("تبحث/ين/ون", "ar")).toEqual(["تبحث", "تبحثين", "تبحثون"]);
    expect(forms("صوّر/ي/وا", "ar")).toEqual(["صوّر", "صوّري", "صوّروا"]);
  });

  it("resolves plural-only suffixes", () => {
    expect(forms("موقعك(م)", "ar")).toEqual(["موقعك", "موقعك", "موقعكم"]);
    expect(forms("وصلت(م) إلى الوجهة!", "ar")[2]).toBe("وصلتم إلى الوجهة!");
  });

  it("resolves free forms", () => {
    expect(forms("[اختر|اختاري|اختاروا] وجهة", "ar")).toEqual([
      "اختر وجهة",
      "اختاري وجهة",
      "اختاروا وجهة",
    ]);
    expect(forms("و[املأ|املئي|املؤوا] القيم", "ar")[1]).toBe("واملئي القيم");
  });

  it("leaves placeholders, Latin text and plain text alone", () => {
    for (const text of [
      "تحدي الشهر: {title} · {done}/{goal}",
      "CHMv2 © Meta وWRI ‏(CC BY 4.0)",
      "الملاحة",
    ]) {
      expect(genderizeArabic(text, "masculine")).toBe(text);
      expect(genderizeArabic(text, "feminine")).toBe(text);
    }
  });
});

describe("English", () => {
  it("is the same in every form", () => {
    expect(forms("Find a route", "en")).toEqual(Array(3).fill("Find a route"));
  });
});

/** Every string in a nested object, with its key path. */
function* allStrings(
  value: unknown,
  path = "",
): Generator<[path: string, text: string]> {
  if (typeof value === "string") yield [path, value];
  else if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value))
      yield* allStrings(child, path ? `${path}.${key}` : key);
}

// What a marker looks like once it is left in the text by mistake.
const LEFTOVER = /[[\]|]|[א-תء-ي]\/|\/[א-תء-ي]|[א-תء-ي]\([א-תء-ي]+\)/;

describe("every string", () => {
  for (const lang of Object.keys(LANGUAGES) as Lang[]) {
    for (const address of ADDRESSES) {
      it(`resolves in ${lang}, ${address}, with no markers left`, () => {
        const resolved = resolveStrings(STRINGS[lang], lang, address);
        const leftovers = [...allStrings(resolved)].filter(([, text]) =>
          LEFTOVER.test(text),
        );
        expect(leftovers).toEqual([]);
      });
    }

    it(`keeps every placeholder in ${lang}`, () => {
      const placeholders = (text: string) =>
        (text.match(/\{\w+\}/g) ?? []).sort();
      const source = new Map(allStrings(STRINGS[lang]));
      for (const address of ADDRESSES) {
        for (const [path, text] of allStrings(
          resolveStrings(STRINGS[lang], lang, address),
        )) {
          expect(placeholders(text), `${path} (${address})`).toEqual(
            placeholders(source.get(path)!),
          );
        }
      }
    });
  }

  it("changes no string that has no markers", () => {
    for (const lang of ["he", "ar"] as const) {
      for (const [path, text] of allStrings(STRINGS[lang])) {
        if (/[[/(]/.test(text)) continue;
        for (const address of ADDRESSES) {
          expect(resolveText(text, lang, address), path).toBe(text);
        }
      }
    }
  });
});

describe("isAddress", () => {
  it("accepts the three forms only", () => {
    for (const address of ADDRESSES) expect(isAddress(address)).toBe(true);
    expect(isAddress("neutral")).toBe(false);
    expect(isAddress(null)).toBe(false);
  });
});
