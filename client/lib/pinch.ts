/*
 * Pinching zooms the map and nothing else. Most phones follow the page's
 * touch-action (styles/global.css); this stops what that does not reach:
 * Safari's own gesture events, and a laptop's trackpad, whose pinch comes as
 * a wheel event with ctrlKey. The map reads its gestures itself
 * (features/map/gestures.ts), before they get here, so it still zooms.
 *
 * The browser's own zoom, Ctrl or Cmd with + and - or with a mouse's wheel,
 * still works, for whoever needs larger text.
 */
export function blockPagePinch(target: Window = window) {
  // Really held down, not the ctrlKey a trackpad's pinch comes with.
  let ctrlHeld = false;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Control") ctrlHeld = event.type === "keydown";
  };
  const onBlur = () => {
    ctrlHeld = false;
  };
  const onWheel = (event: WheelEvent) => {
    if (event.ctrlKey && !ctrlHeld) event.preventDefault();
  };
  const onGesture = (event: Event) => event.preventDefault();

  target.addEventListener("keydown", onKey, true);
  target.addEventListener("keyup", onKey, true);
  target.addEventListener("blur", onBlur);
  target.addEventListener("wheel", onWheel, { passive: false });
  target.addEventListener("gesturestart", onGesture, { passive: false });
  target.addEventListener("gesturechange", onGesture, { passive: false });
  return () => {
    target.removeEventListener("keydown", onKey, true);
    target.removeEventListener("keyup", onKey, true);
    target.removeEventListener("blur", onBlur);
    target.removeEventListener("wheel", onWheel);
    target.removeEventListener("gesturestart", onGesture);
    target.removeEventListener("gesturechange", onGesture);
  };
}
