import { useId } from "react";
import { FICUS_CROWN, FICUS_CUTS, FICUS_OUTLINE } from "./ficusPaths";

/*
 * The icons of the route cards and the start and destination fields, from
 * the Figma's route suggestions (1058:525). Drawn in currentColor, with the
 * details (the clock's hands, the crown's cuts, the dot's ring) in
 * --icon-detail, so a card can colour them for its background and theme.
 */

/** "אייקון · זמן", 17px: a hand-drawn clock. */
export function ClockIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 17 17"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8.50719 0.0083833C12.8072 -0.191617 16.5072 3.20838 16.7072 7.90838C16.9072 12.4084 13.5072 16.5084 8.80719 16.7084C4.20719 16.9084 0.207191 13.7084 0.00719082 9.00838C-0.192809 4.20838 3.80719 0.208383 8.50719 0.0083833Z"
        fill="currentColor"
      />
      <path
        d="M8.5 3.6L8.4 8.9L12 11"
        stroke="var(--icon-detail)"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * "אייקון · צל", 12 × 13px: the top of a ficus stamp's crown, as the Figma
 * crops it (the stamp turned -1.25°, its window from x 4.87 and y 0).
 */
export function ShadeIcon() {
  const mask = useId();
  return (
    <svg
      width="12"
      height="13"
      viewBox="4.87 0 12 13"
      fill="none"
      aria-hidden="true"
    >
      <g transform="rotate(-1.25 13.25 10.23)">
        <mask
          id={mask}
          style={{ maskType: "alpha" }}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="27"
          height="21"
        >
          <path d={FICUS_OUTLINE} fill="#000" />
        </mask>
        <g mask={`url(#${mask})`}>
          <path d={FICUS_CROWN} fill="currentColor" />
          <path d={FICUS_CUTS} fill="var(--icon-detail)" />
        </g>
      </g>
    </svg>
  );
}

/** The start's dot, 18.4px: a dark dot in a white ring on a yellow halo. */
export function StartDotIcon() {
  return (
    <svg
      width="18.3984"
      height="18.3984"
      viewBox="0 0 18.3984 18.3984"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="9.19919" cy="9.19919" r="9.19919" fill="var(--color-sun)" />
      <circle
        cx="9.19866"
        cy="9.1967"
        r="3.51022"
        fill="var(--map-marker)"
        stroke="var(--map-marker-ring)"
        strokeWidth="1.69459"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The destination's pin, 13 × 17px: dark, ringed, with a yellow eye. */
export function PinIcon() {
  return (
    <svg
      width="14.1235"
      height="18.4334"
      viewBox="0 0 14.1235 18.4334"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M7.06175 17.6544C7.06175 17.6544 0.504411 9.93689 0.504411 7.06175C0.504411 3.38964 3.38964 0.504411 7.06175 0.504411C10.7339 0.504411 13.6191 3.38964 13.6191 7.06175C13.6191 9.93689 7.06175 17.6544 7.06175 17.6544Z"
        fill="var(--map-marker)"
        stroke="var(--map-marker-ring)"
        strokeWidth="1.00882"
      />
      <circle cx="7.06153" cy="7.06424" r="2.52205" fill="var(--color-sun)" />
    </svg>
  );
}
