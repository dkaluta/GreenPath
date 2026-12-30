/** The default tree, as every tree to check is drawn ("עץ לאימות", 1834:1750). */
const TREE =
  "M12.896 8.104L13.463 10.194L16.132 10.136L17.015 10.599L17.756 12.452L17.768 13.02L17.487 14.428L16.648 15.201L16.537 17.252L15.077 18.864L13.379 18.854L14.344 27.422L10.416 27.609L10.874 21.089L9.17 20.472L7.48 19.006L8.297 17.174L7.223 16.855L6.238 15.607L6.09 12.394L6.951 11.504L8.317 10.968L9.129 8.902L10.15 8.241L12.896 8.104Z";

/** That tree alone, in the text colour, `height` pixels tall. */
export function TreeGlyph({ height }: { height: number }) {
  return (
    <svg
      width={(height * 12) / 19.5}
      height={height}
      viewBox="5.95 8.15 12 19.5"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={TREE} />
    </svg>
  );
}

/**
 * A tree in the corners of a viewfinder: the Figma's "סורק עץ" (1841:3857),
 * for everything that photographs a tree. The Figma draws it 1.5 low in its
 * box and sets the box higher; here the box starts lower, so centring it
 * centres the drawing.
 */
export function ScanIcon({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={(size * 24) / 32}
      height={size}
      viewBox="0 1.5 24 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 10V6C2 4.667 2.667 4 4 4H8M16 4H20C21.333 4 22 4.667 22 6V10M22 25V29C22 30.333 21.333 31 20 31H16M8 31H4C2.667 31 2 30.333 2 29V25"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d={TREE} fill="currentColor" />
    </svg>
  );
}
