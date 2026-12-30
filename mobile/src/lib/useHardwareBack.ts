import { useEffect, useLayoutEffect, useRef } from "react";
import { BackHandler } from "react-native";

/**
 * While `on`, Android's back calls `onBack` instead of closing the screen.
 * On the iPhone there is no such button, and nothing happens.
 */
export function useHardwareBack(on: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useLayoutEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!on) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        latest.current();
        return true;
      },
    );
    return () => subscription.remove();
  }, [on]);
}
