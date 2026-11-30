// Read before anything draws, so localStorage must be in place first.
import "expo-sqlite/localStorage/install";
import {
  ADDRESS_STORAGE_KEY,
  DEFAULT_ADDRESS,
  isAddress,
  type Address,
} from "@client/lib/i18n/address";
import { reloadAppAsync } from "expo";

/*
 * How the app speaks to the person in Hebrew and Arabic: in the plural (the
 * default), or in the feminine or masculine singular. The same choice as
 * the web app's menu (client/lib/i18n/address.ts), under the same
 * localStorage key, and kept with the profile once signed in (see
 * syncAddress in ./auth.tsx). The words are rendered once at start, so a
 * change restarts the app, as the web reloads the page.
 */

export { ADDRESSES, type Address } from "@client/lib/i18n/address";

/** The form the words are in for this run of the app. */
export const ADDRESS: Address = readAddress();

function readAddress(): Address {
  try {
    const saved = localStorage.getItem(ADDRESS_STORAGE_KEY);
    return isAddress(saved) ? saved : DEFAULT_ADDRESS;
  } catch {
    return DEFAULT_ADDRESS;
  }
}

/** Saves the choice on this phone and restarts in it. */
export function setAddress(address: Address) {
  if (address === ADDRESS) return;
  try {
    localStorage.setItem(ADDRESS_STORAGE_KEY, address);
  } catch {
    return;
  }
  void reloadAppAsync("Form of address changed");
}
