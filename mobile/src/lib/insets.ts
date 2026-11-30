import { I18nManager } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";

/**
 * The side safe areas as a style's `left` and `right`. Safe area insets are
 * physical, but React Native swaps `left` and `right` in styles when the
 * layout is right to left, so they are swapped back here. On the iPhone
 * Duo the status bar can run down a side, so these are not always zero.
 */
export function sideInsets(insets: EdgeInsets) {
  return I18nManager.isRTL
    ? { left: insets.right, right: insets.left }
    : { left: insets.left, right: insets.right };
}
