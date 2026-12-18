import type { ComponentProps } from "react";
import { I18nManager } from "react-native";
import {
  SymbolView as NativeSymbolView,
  type AndroidSymbol,
} from "expo-symbols";

export * from "expo-symbols";

/*
 * Android only (metro.config.js sends `expo-symbols` here): the screens
 * name SF Symbols, which Android does not have, so each is drawn as the
 * Material Symbol that means the same. A name missing here draws nothing,
 * as on Android before; add it to SF_TO_MATERIAL.
 */

/** Forward and back flip in right to left, as SF Symbols' chevrons do. */
const rtl = I18nManager.isRTL;

export const SF_TO_MATERIAL: Record<string, AndroidSymbol> = {
  "arrow.counterclockwise.circle.fill": "replay",
  "arrow.down.left": "turn_sharp_left",
  "arrow.down.right": "turn_sharp_right",
  "arrow.triangle.turn.up.right.diamond": "alt_route",
  "arrow.trianglehead.counterclockwise": "replay",
  // Turn arrows show a real-world direction: never mirrored.
  "arrow.turn.up.left": "turn_left",
  "arrow.turn.up.right": "turn_right",
  "arrow.up.left": "turn_slight_left",
  "arrow.up.right": "turn_slight_right",
  "camera.fill": "photo_camera",
  "camera.macro": "potted_plant",
  checkmark: "check",
  "checkmark.circle.fill": "check_circle",
  "chevron.backward": rtl ? "chevron_right" : "chevron_left",
  "chevron.forward": rtl ? "chevron_left" : "chevron_right",
  clock: "schedule",
  "clock.fill": "schedule",
  dice: "casino",
  "figure.walk": "directions_walk",
  globe: "language",
  "info.circle": "info",
  leaf: "eco",
  "leaf.fill": "eco",
  location: "my_location",
  "location.circle.fill": "my_location",
  "location.fill": "near_me",
  magnifyingglass: "search",
  "map.fill": "layers",
  "mappin.and.ellipse": "pin_drop",
  "mappin.circle.fill": "location_on",
  minus: "remove",
  "person.badge.key": "passkey",
  "person.badge.key.fill": "passkey",
  "person.crop.circle": "account_circle",
  "person.fill": "person",
  plus: "add",
  ruler: "straighten",
  "shoeprints.fill": "footprint",
  "speaker.slash.fill": "volume_off",
  "speaker.wave.2.fill": "volume_up",
  "square.and.arrow.up": "share",
  "square.3.layers.3d": "layers",
  "sun.max": "sunny",
  tree: "park",
  "tree.fill": "park",
  xmark: "close",
  "xmark.circle.fill": "cancel",
};

type Props = ComponentProps<typeof NativeSymbolView>;

export function SymbolView({ name, ...props }: Props) {
  const android =
    typeof name === "string" ? SF_TO_MATERIAL[name] : name.android;
  return <NativeSymbolView {...props} name={{ android }} />;
}
