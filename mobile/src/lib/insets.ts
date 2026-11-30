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

/**
 * A style that pins something to the physical right edge, past the safe
 * area, in either direction. The map's own controls stay on the right as
 * in Apple Maps: they belong to the map, which does not mirror.
 */
export function physicalRight(insets: EdgeInsets, margin: number) {
  const value = margin + insets.right;
  return I18nManager.isRTL ? { left: value } : { right: value };
}
