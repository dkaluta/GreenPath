import { useId } from "react";
import { t } from "../../lib/i18n";
import {
  AFRICA_EUROPE_ASIA,
  AUSTRALIA,
  NORTH_AMERICA,
  SOUTH_AMERICA,
} from "./worldMap";
import styles from "./OriginMap.module.css";
import type { OriginRegion } from "./speciesFacts";

/** An ellipse of the map: its centre and radii. */
type Part = [cx: number, cy: number, rx: number, ry: number];

/*
 * Where each region is on the Figma's map (1938:2593, 326 by 157): the part
 * of the land to fill, the origin's mark, and the middle of its label. No
 * mark where Israel itself is in the region: its pin is there already.
 */
const REGIONS: Record<
  OriginRegion,
  { land: Part[]; mark?: [number, number]; label: [number, number] }
> = {
  caucasus: { land: [[207, 52, 13, 8]], mark: [212, 51], label: [246, 55] },
  tropicalAsia: {
    land: [[250, 82, 32, 20]],
    mark: [254, 82],
    label: [262, 112],
  },
  southAsia: {
    land: [
      [246, 80, 34, 20],
      [285, 128, 18, 18],
    ],
    mark: [230, 80],
    label: [236, 110],
  },
  mediterranean: { land: [[176, 62, 32, 13]], label: [168, 90] },
  easternMediterranean: { land: [[201, 58, 20, 11]], label: [196, 90] },
  arabia: { land: [[215, 74, 20, 13]], mark: [208, 78], label: [214, 104] },
  southAmerica: {
    land: [[92, 130, 60, 60]],
    mark: [92, 124],
    label: [92, 187],
  },
  easternAustralia: {
    land: [[294, 140, 14, 24]],
    mark: [291, 137],
    label: [284, 176],
  },
};

const ISRAEL: [number, number] = [193.9, 66];

/**
 * The world, dashed, with the part a tree comes from filled, and Israel's
 * pin. The words above it say the same, so screen readers skip it. It is a
 * map: it does not mirror.
 */
export function OriginMap({ region }: { region: OriginRegion }) {
  const clip = useId();
  const { land, mark, label } = REGIONS[region];
  return (
    <svg
      className={styles.map}
      viewBox="-20 -4 366 198"
      aria-hidden="true"
      focusable="false"
      direction="ltr"
    >
      <clipPath id={clip}>
        {land.map(([cx, cy, rx, ry]) => (
          <ellipse key={`${cx},${cy}`} cx={cx} cy={cy} rx={rx} ry={ry} />
        ))}
      </clipPath>
      <g className={styles.land}>
        <path d={AFRICA_EUROPE_ASIA} />
        <path d={AUSTRALIA} />
        <path d={NORTH_AMERICA} />
        <path d={SOUTH_AMERICA} transform="translate(70 89)" />
      </g>
      <g className={styles.filled} clipPath={`url(#${clip})`}>
        <path d={AFRICA_EUROPE_ASIA} fillRule="evenodd" />
        <path d={AUSTRALIA} />
        <path d={SOUTH_AMERICA} transform="translate(70 89)" />
      </g>
      {mark ? (
        <g transform={`translate(${mark[0]} ${mark[1]})`}>
          <circle r="10" className={styles.sun} />
          <circle r="5" className={styles.dot} />
        </g>
      ) : null}
      <g transform={`translate(${ISRAEL[0] - 8.9} ${ISRAEL[1] - 23.3})`}>
        <path
          className={styles.pin}
          d="M 8.9 23.3 C 8.9 23.3 0 12.8 0 8.9 C 0 3.9 3.9 0 8.9 0 C 13.9 0 17.8 3.9 17.8 8.9 C 17.8 12.8 8.9 23.3 8.9 23.3 Z"
        />
        <circle cx="8.9" cy="8.9" r="3.5" className={styles.sun} />
      </g>
      <text className={styles.label} x={ISRAEL[0]} y="37">
        {t.collection.israel}
      </text>
      <text className={styles.label} x={label[0]} y={label[1]}>
        {t.collection.regions[region]}
      </text>
    </svg>
  );
}
