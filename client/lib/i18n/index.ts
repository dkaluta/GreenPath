import { ADDRESS, LANG } from "../config";
import { ADDRESS_STORAGE_KEY, resolveStrings, type Address } from "./address";
import { LANG_STORAGE_KEY, type Lang } from "./languages";
import { STRINGS } from "./strings";

export { ADDRESSES, type Address } from "./address";
export { LANGUAGES, OFFERED, type Lang } from "./languages";
export type { Strings } from "./strings";

/**
 * The words for the current language: `t.nav.map`, `t.screens.home.title`.
 *
 * The language and the form of address are fixed for the life of the page
 * (see client/lib/config.ts), so this is a plain object, not a hook. The
 * Hebrew and Arabic gender markers ("חפש/י/ו") are resolved here, once.
 */
export const t = resolveStrings(STRINGS[LANG], LANG, ADDRESS);

// client/index.html titles the tab in Hebrew; name it in the chosen language.
if (typeof document !== "undefined") document.title = t.appName;

/**
 * Switches language. Saves the choice and reloads, so every part of the
 * app - text, direction, dates, the calendar - starts again in the new one.
 */
export function setLanguage(lang: Lang) {
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  window.location.reload();
}

/**
 * Switches between plural, feminine and masculine address. Saves the choice
 * and reloads, like setLanguage. Returns false, without reloading, when the
 * browser refuses to save it.
 */
export function setAddress(address: Address): boolean {
  try {
    localStorage.setItem(ADDRESS_STORAGE_KEY, address);
    if (localStorage.getItem(ADDRESS_STORAGE_KEY) !== address) return false;
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
