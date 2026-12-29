import { fill, LANG } from "./i18n";

/*
 * Numbers in the words of strings.ts, in the app's language: the phone's
 * copy of the web's client/features/walks/format.ts, which reads the
 * browser's settings.
 */

/** A plain number: 1,640. */
export function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat(LANG, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

/** 0.78 -> "78%". */
export function formatPercent(share: number) {
  return new Intl.NumberFormat(LANG, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(share);
}

/** Picks the singular or plural text and fills in the count. */
export function plural(forms: { one: string; other: string }, count: number) {
  return fill(count === 1 ? forms.one : forms.other, {
    count: formatNumber(count),
  });
}
