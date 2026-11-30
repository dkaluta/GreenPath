/*
 * Numbers in Hebrew, Arabic and English, the same as in the browser.
 *
 * Hermes's own Intl.NumberFormat on iOS converts units ("25 minutes" comes
 * out as "1,500 s") and has no formatToParts, so the app replaces it with
 * FormatJS's, with data for our three languages only. Imported first, in
 * src/app/_layout.tsx, before anything formats a number.
 */
import "@formatjs/intl-getcanonicallocales/polyfill-force.js";
import "@formatjs/intl-locale/polyfill-force.js";
import "@formatjs/intl-pluralrules/polyfill-force.js";
import "@formatjs/intl-pluralrules/locale-data/he.js";
import "@formatjs/intl-pluralrules/locale-data/ar.js";
import "@formatjs/intl-pluralrules/locale-data/en.js";
import "@formatjs/intl-numberformat/polyfill-force.js";
import "@formatjs/intl-numberformat/locale-data/he.js";
import "@formatjs/intl-numberformat/locale-data/ar.js";
import "@formatjs/intl-numberformat/locale-data/en.js";
