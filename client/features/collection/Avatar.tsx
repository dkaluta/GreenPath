import { cx } from "../../lib/cx";
import styles from "./Avatar.module.css";
import type { Rank } from "./progress";
import { RankIcon } from "./RankIcon";

/**
 * "Me": the rank icon in a ring that fills towards the next rank, with the
 * rank's number on a badge. Wireframe 644:27938, where it replaced a plain
 * person icon so it is clear it leads to the personal guide.
 */
export function Avatar({
  rank,
  className,
}: {
  rank: Rank;
  className?: string;
}) {
  const r = 20;
  const length = 2 * Math.PI * r;
  return (
    <span className={cx(styles.avatar, className)}>
      <svg className={styles.ring} viewBox="0 0 48 48" aria-hidden="true">
        <circle className={styles.track} cx="24" cy="24" r={r} />
        <circle
          className={styles.fill}
          cx="24"
          cy="24"
          r={r}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - rank.progress)}
        />
      </svg>
      <RankIcon rank={rank.key} size={22} />
      <span className={styles.badge} aria-hidden="true">
        {rank.level}
      </span>
    </span>
  );
}
