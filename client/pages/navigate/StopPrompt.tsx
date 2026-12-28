import { useEffect, useId, useRef } from "react";
import { useNavigate } from "react-router";
import { TreeGlyph } from "../../features/contributions/ScanIcon";
import { startFlow, type StopTree } from "../../features/verifications/flow";
import { ensureWalk } from "../../features/walks/session";
import { useAuth } from "../../lib/auth";
import { t } from "../../lib/i18n";
import styles from "./StopPrompt.module.css";

/**
 * Figma 1762:29809, "עץ לאימות": the brown card at the bottom of the map
 * that asks to verify a tree on the way, with the default tree every tree to
 * check is drawn as. It says nothing of the tree's kind or whether it is rare: that is
 * for the check to find out. A tree photographed before whose species nobody
 * could tell (server/lib/unidentified.ts) asks for that instead. NavigatePage opens it over the live navigation; StopPage shows it
 * over a map of its own (opened from the home map, or after signing in).
 *
 * "Verify" starts the check of `tree` (features/verifications/flow.ts) and
 * goes on to the camera, or to sign-in first. "Not now" calls `onLater`, as
 * does Escape.
 */
export function StopPrompt({
  tree,
  onLater,
}: {
  tree: StopTree;
  onLater: () => void;
}) {
  const navigate = useNavigate();
  const { user, ensureAccount } = useAuth();
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    // Without scrolling: a phone would scroll the page to it, a jump.
    panel.current?.focus({ preventScroll: true });
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onLater();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onLater]);

  async function verify() {
    startFlow(tree);
    if (!user) {
      // Nobody signed in: a temporary account (client/lib/auth.tsx). If
      // that cannot be made, sign in, and StopPage picks the check up again.
      try {
        await ensureAccount();
      } catch (error) {
        console.error("Could not start a temporary account:", error);
        navigate("/signin", { state: { from: "/navigate/stop" } });
        return;
      }
    }
    ensureWalk();
    navigate("/navigate/capture");
  }

  return (
    <section
      ref={panel}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={styles.panel}
    >
      <div className={styles.about}>
        <span className={styles.tree} aria-hidden="true">
          <TreeGlyph height={39} />
        </span>
        <div className={styles.words}>
          <h2 id={titleId} className={styles.title}>
            {tree.needsSpecies ? t.verify.stop.whichTitle : t.verify.stop.title}
          </h2>
          <p className={styles.body}>
            {tree.needsSpecies ? t.verify.stop.whichBody : t.verify.stop.body}
          </p>
        </div>
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.verify}
          onClick={() => void verify()}
        >
          {tree.needsSpecies
            ? t.verify.stop.identify
            : t.verify.stop.photograph}
        </button>
        <button type="button" className={styles.later} onClick={onLater}>
          {t.verify.stop.later}
          {/* Mirrored by the browser in right-to-left: it points onward. */}
          <span aria-hidden="true"> &gt;</span>
        </button>
      </div>
    </section>
  );
}
