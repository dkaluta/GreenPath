import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { ROLL, ROLL_MS, rollFrames } from "./roll";
import crown from "./splash-crown.svg";
import styles from "./LaunchIntro.module.css";

/** When the screen starts to fade (a moment after the crown is still), and how long the fade takes. */
const HOLD_MS = ROLL.delayMs + ROLL_MS + 250;
const FADE_MS = 320;

/**
 * The opening (Figma "Ready for dev", 1058:668, "ספלאש פתיחה"): the yellow
 * screen with the logo; the dashed outline waits a moment, then the crown
 * rolls in from off the screen at the name's side, over the name, and
 * settles into it (./roll.ts); then the screen fades into the app. Once
 * per page load, about 3 s. Not at all under reduced motion.
 *
 * client/index.html paints the same yellow before any code loads, so
 * nothing white shows before it; when this is over it marks
 * <html data-launched> to let the page's own background back.
 *
 * As mobile/src/components/LaunchIntro.tsx does on the phone.
 */
export function LaunchIntro() {
  const [still] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [phase, setPhase] = useState<"in" | "out" | "gone">(
    still ? "gone" : "in",
  );

  // The roll, worked out for this screen: from just past its edge.
  const fill = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = fill.current;
    if (still || !el) return;
    const box = el.getBoundingClientRect();
    const fromLeft = getComputedStyle(el).direction === "rtl";
    const room = fromLeft ? box.left : window.innerWidth - box.right;
    const frames = rollFrames(room / box.width + 1.25, fromLeft);
    const roll = el.animate(
      frames.t.map((offset, i) => ({
        offset,
        transform: `translate(${frames.x[i] * box.width}px, ${frames.y[i] * box.width}px) rotate(${frames.rotate[i]}deg)`,
      })),
      { duration: ROLL_MS, delay: ROLL.delayMs, fill: "both" },
    );
    return () => roll.cancel();
  }, [still]);

  // Timed from the first draw.
  useEffect(() => {
    if (still) return;
    const fade = setTimeout(() => setPhase("out"), HOLD_MS);
    const end = setTimeout(() => setPhase("gone"), HOLD_MS + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(end);
    };
  }, [still]);

  useEffect(() => {
    if (phase === "gone") launched();
  }, [phase]);

  if (phase === "gone") return null;
  return (
    <div
      className={cx(styles.screen, phase === "out" && styles.out)}
      aria-hidden="true"
    >
      <div className={styles.logo}>
        <span
          className={styles.crown}
          style={
            { "--landed": `${ROLL.delayMs + ROLL.inMs}ms` } as CSSProperties
          }
        >
          <svg
            className={styles.outline}
            viewBox="189 336 91 91"
            fill="none"
            focusable="false"
          >
            <path d="M190 376.5L212.5 349.5L247 337L270.5 374L279 406.5L254 425.5L192.5 422Z" />
          </svg>
          <span
            ref={fill}
            className={styles.fill}
            style={{ "--art": `url("${crown}")` } as CSSProperties}
          />
        </span>
        <span className={styles.name}>{t.appName}</span>
      </div>
    </div>
  );
}

/**
 * Lets the page's own background back. Where the browser keeps a bar of
 * its own over the page (Chrome on Android), it takes the map's land
 * colour, so the bar and the map read as one.
 */
function launched() {
  document.documentElement.dataset.launched = "";
  const meta = document.querySelector('meta[name="theme-color"]');
  const land = getComputedStyle(document.documentElement)
    .getPropertyValue("--map-land")
    .trim();
  if (meta && land) meta.setAttribute("content", land);
  else meta?.remove();
}
