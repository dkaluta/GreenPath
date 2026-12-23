import { RANK_ART } from "./rankArt";
import type { RankKey } from "./progress";

/**
 * A rank's stage of growth (rankArt.ts), filled with the text colour.
 * Decorative: the rank's name is always said in text next to it.
 */
export function RankIcon({
  rank,
  size = 24,
  className,
}: {
  rank: RankKey;
  size?: number;
  className?: string;
}) {
  const url = `url("${RANK_ART[rank]}")`;
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{
        display: "inline-block",
        inlineSize: size,
        blockSize: size,
        backgroundColor: "currentColor",
        mask: `${url} center / contain no-repeat`,
        WebkitMask: `${url} center / contain no-repeat`,
      }}
    />
  );
}
