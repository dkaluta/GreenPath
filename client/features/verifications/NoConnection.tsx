import { t } from "../../lib/i18n";
import styles from "./NoConnection.module.css";

/**
 * In place of a screen that saves something, when not even a temporary
 * account could be started (client/lib/auth.tsx, useAccount). Never a wall
 * to sign up at: only trying again.
 */
export function NoConnection({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.prompt} role="alert">
      <p className={styles.title}>{t.verify.noConnection}</p>
      <button type="button" className={styles.retry} onClick={onRetry}>
        {t.collection.retry}
      </button>
    </div>
  );
}
