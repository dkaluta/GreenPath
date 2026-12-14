import { useEffect, useState, type CSSProperties } from "react";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import crown from "./splash-crown.svg";
import styles from "./LaunchIntro.module.css";

/** When the screen starts to fade, and how long the fade takes. */
const HOLD_MS = 1050;
const FADE_MS = 320;

/**
 * The opening (Figma "Ready for dev", 1058:668, "ספלאש פתיחה"): the yellow
 * screen with the logo, whose crown flies in from beside the name, turning,
 * and settles into its dashed outline; then the screen fades into the app.
 * Once per page load, under 1.5 s. Not at all under reduced motion.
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
        <span className={styles.crown}>
          <svg
            className={styles.outline}
            viewBox="189 336 91 91"
            fill="none"
            focusable="false"
          >
            <path d="M190 376.5L212.5 349.5L247 337L270.5 374L279 406.5L254 425.5L192.5 422Z" />
          </svg>
          <span
            className={styles.fill}
            style={{ "--art": `url("${crown}")` } as CSSProperties}
          />
        </span>
        <span className={styles.name}>{t.appName}</span>
      </div>
    </div>
  );
}

/** Lets the page's own background and the browser's colour back. */
function launched() {
  document.documentElement.dataset.launched = "";
  document.querySelector('meta[name="theme-color"]')?.remove();
}
