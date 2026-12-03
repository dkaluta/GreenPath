import { t } from "../../lib/i18n";
import styles from "./DemoBadge.module.css";
import { useDemoMode } from "./mode";

/** A small "demo" tag at the top of the screen while demo mode is on. */
export function DemoBadge() {
  const demo = useDemoMode();
  if (!demo) return null;
  return (
    <span className={styles.badge} role="status">
      {t.map.tree.demo}
    </span>
  );
}
