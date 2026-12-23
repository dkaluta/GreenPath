/*
 * A ripple where a button is pressed, in place of the browser's blue (or
 * grey) tap square on phones (-webkit-tap-highlight-color, off in
 * global.css). One listener for the whole page: a press on a button, a
 * link or anything with role="button" draws a soft circle that grows from
 * the finger and fades, clipped to the control's own rounded shape.
 *
 * The ripple is drawn in a layer of its own, fixed over the control, so
 * the control's styles (position, overflow) are never touched.
 */

const PRESSABLE =
  'button, a[href], [role="button"], [role="menuitem"], [role="tab"], [role="option"], label:has(> input), summary';

/** How long the circle takes to grow, then to fade, in milliseconds. */
export const RIPPLE_GROW_MS = 450;
const RIPPLE_FADE_MS = 300;

/** The control a press at `target` lands on, or null for none. */
export function pressedControl(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const control = target.closest<HTMLElement>(PRESSABLE);
  if (!control) return null;
  if (control.matches(":disabled, [aria-disabled='true'], [data-no-ripple]"))
    return null;
  // The map draws itself; a press there is a pan, not a button.
  if (control.closest(".maplibregl-canvas-container")) return null;
  return control;
}

/**
 * The circle's size and place for a press at (x, y) on a control at `box`:
 * big enough to reach the farthest corner from the finger.
 */
export function rippleCircle(
  box: { left: number; top: number; width: number; height: number },
  x: number,
  y: number,
) {
  const dx = Math.max(x - box.left, box.left + box.width - x);
  const dy = Math.max(y - box.top, box.top + box.height - y);
  const radius = Math.hypot(dx, dy);
  return {
    size: radius * 2,
    left: x - box.left - radius,
    top: y - box.top - radius,
  };
}

/** Listens for presses on the whole page. Returns a function to stop. */
export function attachRipple(doc: Document = document): () => void {
  const reduced = doc.defaultView?.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  );
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const control = pressedControl(event.target);
    if (!control) return;
    showRipple(doc, control, event.clientX, event.clientY, reduced?.matches);
  };
  doc.addEventListener("pointerdown", onDown, { passive: true });
  return () => doc.removeEventListener("pointerdown", onDown);
}

function showRipple(
  doc: Document,
  control: HTMLElement,
  x: number,
  y: number,
  still = false,
) {
  const box = control.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  const look = doc.defaultView?.getComputedStyle(control);

  const layer = doc.createElement("span");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, {
    position: "fixed",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius: look?.borderRadius ?? "0",
    overflow: "hidden",
    pointerEvents: "none",
    zIndex: "2147483647",
  } satisfies Partial<CSSStyleDeclaration>);

  const { size, left, top } = rippleCircle(box, x, y);
  const circle = doc.createElement("span");
  Object.assign(circle.style, {
    position: "absolute",
    left: `${left}px`,
    top: `${top}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    // The control's own ink, faint: brown on light, light on brown.
    backgroundColor: look?.color ?? "currentColor",
    opacity: "0.18",
    transform: still ? "scale(1)" : "scale(0)",
  } satisfies Partial<CSSStyleDeclaration>);
  layer.append(circle);
  doc.body.append(layer);

  const grow = still
    ? null
    : circle.animate?.([{ transform: "scale(0)" }, { transform: "scale(1)" }], {
        duration: RIPPLE_GROW_MS,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards",
      });

  // Fades once the finger is up and the circle has grown.
  const fade = () => {
    doc.removeEventListener("pointerup", fade);
    doc.removeEventListener("pointercancel", fade);
    const start = () => {
      const out = circle.animate?.([{ opacity: 0.18 }, { opacity: 0 }], {
        duration: RIPPLE_FADE_MS,
        fill: "forwards",
      });
      if (out) out.onfinish = () => layer.remove();
      else layer.remove();
    };
    if (grow && grow.playState === "running") grow.onfinish = start;
    else start();
  };
  doc.addEventListener("pointerup", fade);
  doc.addEventListener("pointercancel", fade);
  // Never left behind, whatever happens to the press.
  setTimeout(() => layer.remove(), 3000);
}
