import { useEffect } from "react";
import { useLocation } from "react-router";

/**
 * Installed on an iPhone, a strip of one colour lies behind the clock
 * (.statusBar in client/styles/global.css): without it iOS 26 and later
 * blur the top of the page there. This gives the strip the colour of the
 * screen just under it, so it reads as part of the screen: the map's land,
 * the garden's light grey, the level-up's sky.
 */
export function useStatusBarColor() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (document.documentElement.dataset.installed === undefined) return;
    // A screen may still be downloading, or fading in: looked at again.
    const timers = [0, 300, 1000, 2500].map((ms) => setTimeout(update, ms));
    // The map changes colour with the hour (MapView.tsx).
    window.addEventListener(LAND_CHANGED, update);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener(LAND_CHANGED, update);
    };
  }, [pathname]);
}

/** Sent on `window` when the map's land takes another colour. */
export const LAND_CHANGED = "greenpath:land";

function update() {
  const strip = document.querySelector<HTMLElement>(".statusBar");
  const root = document.getElementById("root");
  if (!strip || !root) return;
  const y = strip.getBoundingClientRect().bottom + 1;
  // The screen's own colour: the topmost box as wide as the screen, not a
  // card or a button on it, nor a dialog over it (those are outside #root).
  const color = document
    .elementsFromPoint(window.innerWidth / 2, y)
    .filter(
      (box) =>
        root.contains(box) && box.clientWidth >= window.innerWidth * 0.99,
    )
    .map(
      (box) =>
        // A map says how its land looks: its canvas has no colour to read.
        (box as HTMLElement).dataset.statusBar ??
        getComputedStyle(box).backgroundColor,
    )
    .find(isSolid);
  if (color) document.documentElement.style.setProperty("--status-bar", color);
}

/** Whether a computed colour hides what is behind it. */
export function isSolid(color: string) {
  if (!color || color === "transparent") return false;
  const alpha = /^rgba\(.*,\s*([\d.]+)\)$|\/\s*([\d.]+)\)$/.exec(color);
  return !alpha || Number(alpha[1] ?? alpha[2]) === 1;
}
