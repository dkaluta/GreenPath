import { Link } from "react-router";
import { t } from "../../lib/i18n";
import { ScanIcon } from "../contributions/ScanIcon";
import styles from "./RoundButtons.module.css";

/**
 * The phone map's two brown circles, one over the other at the end side
 * (Figma 1841:3736, and on a walk): my location, and telling about a tree
 * here, at the path `report`. The screen places them.
 */
export function RoundButtons({
  onLocate,
  report,
  reportLabel,
  className,
}: {
  onLocate: () => void;
  report: string;
  reportLabel: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className={styles.pair}>
        <button
          type="button"
          className={styles.round}
          aria-label={t.map.myLocation}
          title={t.map.myLocation}
          onClick={onLocate}
        >
          <svg width={18} height={18} viewBox="0 0 16 16" aria-hidden="true">
            <circle
              cx="8"
              cy="8"
              r="7"
              fill="none"
              strokeWidth="2"
              stroke="currentColor"
            />
            <circle cx="8" cy="8" r="3" fill="currentColor" />
          </svg>
        </button>
        <Link
          to={report}
          className={styles.round}
          aria-label={reportLabel}
          title={reportLabel}
        >
          <ScanIcon />
        </Link>
      </div>
    </div>
  );
}
