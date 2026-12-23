/*
 * The soft press, in place of the browser's blue (or grey) tap square on
 * phones (-webkit-tap-highlight-color, off in global.css): while a finger
 * or the mouse is down on a button or a link, it sinks a little (scale
 * 0.97) under a faint wash of the brand green, and springs back when let
 * go. Calm, like pressing paper, as suits the map's grain; the same on
 * every phone.
 *
 * One listener for the whole page sets data-pressed on the control
 * (global.css scales it), and lays the green over it in a layer of its
 * own, fixed above the control, so no control's own styles change.
 */

const PRESSABLE =
  'button, a[href], [role="button"], [role="menuitem"], [role="tab"], [role="option"], label:has(> input), summary';

/** The brand green (--color-leaf), and how much of it the press shows. */
const TINT = "rgb(128 175 128 / 0.22)";
/** The press's scale, also in global.css ([data-pressed]). */
export const PRESS_SCALE = 0.97;
const IN_MS = 90;
const OUT_MS = 260;

/** The control a press at `target` lands on, or null for none. */
export function pressedControl(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const control = target.closest<HTMLElement>(PRESSABLE);
  if (!control) return null;
  if (control.matches(":disabled, [aria-disabled='true'], [data-no-press]"))
    return null;
  // The map draws itself; a press there is a pan, not a button.
  if (control.closest(".maplibregl-canvas-container")) return null;
  return control;
}

/** Listens for presses on the whole page. Returns a function to stop. */
export function attachPress(doc: Document = document): () => void {
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const control = pressedControl(event.target);
    if (control) press(doc, control);
  };
  doc.addEventListener("pointerdown", onDown, { passive: true });
  return () => doc.removeEventListener("pointerdown", onDown);
}

function press(doc: Document, control: HTMLElement) {
  const box = control.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  control.dataset.pressed = "";

  const tint = doc.createElement("span");
  tint.setAttribute("aria-hidden", "true");
  Object.assign(tint.style, {
    position: "fixed",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius:
      doc.defaultView?.getComputedStyle(control).borderRadius ?? "0",
    backgroundColor: TINT,
    pointerEvents: "none",
    zIndex: "2147483647",
    // Sinks with the control.
    scale: String(PRESS_SCALE),
    opacity: "0",
    transition: `opacity ${IN_MS}ms ease-out`,
  } satisfies Partial<CSSStyleDeclaration>);
  doc.body.append(tint);
  requestAnimationFrame(() => (tint.style.opacity = "1"));

  const release = () => {
    doc.removeEventListener("pointerup", release);
    doc.removeEventListener("pointercancel", release);
    delete control.dataset.pressed;
    tint.style.transition = `opacity ${OUT_MS}ms ease-out, scale ${OUT_MS}ms var(--ease-spring, ease-out)`;
    tint.style.opacity = "0";
    tint.style.scale = "1";
    setTimeout(() => tint.remove(), OUT_MS + 40);
  };
  doc.addEventListener("pointerup", release);
  doc.addEventListener("pointercancel", release);
  // Never left behind, whatever happens to the press.
  setTimeout(() => {
    if (tint.isConnected) release();
  }, 4000);
}
