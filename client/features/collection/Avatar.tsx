import { cx } from "../../lib/cx";
import styles from "./Avatar.module.css";
import type { Rank } from "./progress";
import { RANK_ART } from "./rankArt";

/**
 * "Me", as Figma's Ready for dev home (1058:955) draws it: the rank's
 * stage of growth (RankIcon, "צמיחת העץ" 1289:442) in brown on a light blob, in a light ring that a
 * brown arc fills clockwise from the top towards the next rank, with a brown
 * tag hanging off its lower corner (`tag`): the points on the map (1841:3736),
 * the stage's name in the garden (1841:4743).
 */
export function Avatar({
  rank,
  tag,
  look = "home",
  className,
}: {
  rank: Rank;
  /** The words on the brown tag; without them, no tag. */
  tag?: string;
  /** "garden": the garden page's ring (1841:4743), yellow inside. */
  look?: "home" | "garden";
  className?: string;
}) {
  const r = 26.04;
  const length = 2 * Math.PI * r;
  return (
    <span
      className={cx(
        styles.avatar,
        look === "garden" && styles.garden,
        className,
      )}
    >
      <svg className={styles.ring} viewBox="0 0 56 56" aria-hidden="true">
        <circle className={styles.track} cx="28" cy="28" r={r} />
        <circle
          className={styles.fill}
          cx="28"
          cy="28"
          r={r}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - rank.progress)}
        />
      </svg>
      <svg className={styles.blob} viewBox="0 0 39.94 40.04" aria-hidden="true">
        <path d="M20.3187 0.0214441C30.7187 -0.478556 39.4187 7.82144 39.9187 19.0214C40.4187 29.7214 32.2187 39.5214 21.0187 40.0214C10.0187 40.5214 0.518695 32.8214 0.0186953 21.6214C-0.481305 10.2214 9.1187 0.521444 20.3187 0.0214441Z" />
      </svg>
      <span
        className={styles.tree}
        data-avatar-tree
        style={{
          maskImage: `url("${RANK_ART[rank.key]}")`,
          WebkitMaskImage: `url("${RANK_ART[rank.key]}")`,
        }}
      />
      {tag ? (
        <span className={styles.badgePlace} aria-hidden="true">
          <span className={styles.badge}>{tag}</span>
        </span>
      ) : null}
    </span>
  );
}
