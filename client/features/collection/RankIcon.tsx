import type { RankKey } from "./progress";

/*
 * The rank icons, from a sprout to an old tree. Drawn in `currentColor`;
 * decorative, since the rank's name is always said in text next to them.
 */
export function RankIcon({
  rank,
  size = 24,
}: {
  rank: RankKey;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[rank]}
    </svg>
  );
}

const PATHS: Record<RankKey, React.ReactNode> = {
  sprout: (
    <>
      <path d="M12 20v-7" />
      <path d="M12 13c0-3-2-5-6-5 0 3 2 5 6 5Z" />
      <path d="M12 13c0-3 2-5 6-5 0 3-2 5-6 5Z" />
    </>
  ),
  sapling: (
    <>
      <path d="M12 21V9" />
      <path d="M12 12c-1-3-3-4-6-4 0 3 2 5 6 5" />
      <path d="M12 9c1-3 3-5 6-5 0 3-2 6-6 6" />
      <path d="M12 16c1-2 3-3 5-3 0 2-2 4-5 4" />
    </>
  ),
  young: (
    <>
      <path d="M12 21v-7" />
      <path d="M12 14l-3-2M12 15l3-2" />
      <circle cx="12" cy="8" r="5" />
    </>
  ),
  veteran: (
    <>
      <path d="M11 21v-5l-3-3M13 21v-5l3-3M12 16v-4" />
      <path d="M7 13a4 4 0 0 1 0-7 5 5 0 0 1 10 0 4 4 0 0 1 0 7Z" />
    </>
  ),
};
