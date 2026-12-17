import { useEffect } from "react";

/**
 * Keeps `--visible-height` on <html> at the height of what the person can
 * see: on phones, the screen above the on-screen keyboard. Safari and
 * Chrome leave the page its full height when the keyboard opens and lay
 * the keyboard over it, so a list under a search field must stop at this
 * height to stay in view (`max-block-size: calc(var(--visible-height) - …)`).
 */
export function useKeyboardSafeArea() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty(
        "--visible-height",
        `${Math.round(viewport.height + viewport.offsetTop)}px`,
      );
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.style.removeProperty("--visible-height");
    };
  }, []);
}
