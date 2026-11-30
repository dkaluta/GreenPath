import { reloadAppAsync } from "expo";
import { I18nManager } from "react-native";
import { DIRECTION } from "./i18n";

/*
 * Right to left for Hebrew and Arabic. React Native lays out the whole app
 * from I18nManager, which is read once at start. It normally follows the
 * phone's language; when the language we picked has the other direction
 * (say a French phone, which gets Hebrew), we set it and restart once.
 */

const wantRTL = DIRECTION === "rtl";

/** False until the layout direction matches the language. */
export const directionReady = I18nManager.isRTL === wantRTL;

export function fixDirection() {
  if (directionReady) return;
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(wantRTL);
  void reloadAppAsync("Layout direction changed");
}
