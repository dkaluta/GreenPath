import { useEffect, useId, useRef } from "react";
import { useNavigate } from "react-router";
import { useCollection } from "../../features/collection/hooks";
import { speciesName } from "../../features/collection/species";
import { startFlow, type StopTree } from "../../features/verifications/flow";
import { ensureWalk } from "../../features/walks/session";
import { useAuth } from "../../lib/auth";
import { t } from "../../lib/i18n";
import styles from "./StopPrompt.module.css";

/**
 * Figma 1058:685, "עץ לאימות": the brown panel across the bottom of the
 * map that asks to verify a tree on the way, with a dashed tree drawn at its
 * edge. NavigatePage opens it over the live navigation; StopPage shows it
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

  const collection = useCollection({ enabled: Boolean(user) });
  const isNew =
    Boolean(tree.species) &&
    collection.isSuccess &&
    !collection.data.species.some(
      (s) => speciesName(s.species) === speciesName(tree.species),
    );

  return (
    <section
      ref={panel}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={styles.panel}
    >
      <span className={styles.outline} aria-hidden="true" />
      <div className={styles.words}>
        <h2 id={titleId} className={styles.title}>
          {t.verify.stop.title}
        </h2>
        <p className={styles.body}>
          {t.verify.stop.body}
          {isNew ? ` ${t.verify.stop.newSpecies}` : null}
        </p>
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.verify}
          onClick={() => void verify()}
        >
          {t.verify.stop.photograph}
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
