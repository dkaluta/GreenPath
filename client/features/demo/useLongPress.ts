import { useRef, type MouseEvent, type PointerEvent } from "react";

/** How long to hold, in milliseconds. */
export const LONG_PRESS_MS = 1200;

/**
 * Pointer handlers that call `onLongPress` after the pointer is held down
 * for LONG_PRESS_MS without moving away. For hidden gestures on things
 * that do nothing when tapped.
 */
export function useLongPress(onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) return;
      clear();
      timer.current = setTimeout(() => {
        timer.current = null;
        onLongPress();
      }, LONG_PRESS_MS);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (event: MouseEvent) => {
      // A long touch opens the context menu on some phones.
      if (timer.current) event.preventDefault();
    },
  };
}
