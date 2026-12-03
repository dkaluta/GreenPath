import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/*
 * The two display settings the brand has to give way to. Liquid Glass
 * turns itself frosted under Reduce Transparency; our own tint over it and
 * the plain-material fallback follow the setting here. Reduce Motion
 * swaps the badge's grow for a plain fade.
 */

function useSetting(
  read: () => Promise<boolean>,
  event: "reduceTransparencyChanged" | "reduceMotionChanged",
) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void read().then((value) => live && setOn(value));
    const sub = AccessibilityInfo.addEventListener(event, setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, [read, event]);
  return on;
}

export function useReduceTransparency() {
  return useSetting(
    AccessibilityInfo.isReduceTransparencyEnabled,
    "reduceTransparencyChanged",
  );
}

export function useReduceMotion() {
  return useSetting(
    AccessibilityInfo.isReduceMotionEnabled,
    "reduceMotionChanged",
  );
}
