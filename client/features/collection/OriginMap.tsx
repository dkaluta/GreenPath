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

/** Corners of a shape on the map; only what is on land in it is filled. */
type Shape = string;

/*
 * Where each region is on the Figma's map (1938:2593, 326 by 157): the part
 * of the land to fill, the origin's mark, and the middle of its label's
 * first line. No mark where Israel itself is in the region: its pin is
 * there already. South America is the one the Figma draws; the others
 * follow it, in the same straight cuts.
 */
const REGIONS: Record<
  OriginRegion,
  {
    land: Shape;
    mark?: [number, number];
    label: [number, number];
    /** Israel's label over its pin, where the region is beside it. */
    israelAbove?: boolean;
  }
> = {
  caucasus: {
    land: "203,48 212,40 226,42 231,52 222,61 206,59",
    mark: [216, 50],
    label: [252, 46],
    israelAbove: true,
  },
  tropicalAsia: {
    land: "246,58 262,58 275,72 268,96 250,96 244,84",
    mark: [255, 76],
    label: [250, 106],
  },
  southAsia: {
    land: "215,70 232,64 247,70 246,84 236,98 220,90",
    mark: [231, 80],
    label: [234, 106],
  },
  mediterranean: {
    land: "140,56 160,50 186,52 202,58 200,70 176,76 146,74",
    label: [166, 88],
  },
  easternMediterranean: {
    land: "180,52 192,47 203,53 206,66 196,74 182,70",
    label: [176, 88],
  },
  arabia: {
    land: "197,68 212,66 222,76 212,90 203,92",
    mark: [209, 81],
    label: [232, 100],
  },
  southAmerica: {
    land: "60,80 124,80 124,180 60,180",
    mark: [83.85, 105.73],
    label: [45, 120.9],
  },
  easternAustralia: {
    land: "281,110 284,128 279,146 294,165 312,140 300,112",
    mark: [291, 137],
    label: [230, 132],
  },
};

const ISRAEL: [number, number] = [193.9, 66.1];

/** In two lines, as the Figma's: cut at the space nearest the middle. */
function twoLines(label: string): string[] {
  const cuts = [...label.matchAll(/ /g)].map((match) => match.index);
  if (!cuts.length) return [label];
  const middle = label.length / 2;
  const cut = cuts.reduce((best, at) =>
    Math.abs(at - middle) < Math.abs(best - middle) ? at : best,
  );
  return [label.slice(0, cut), label.slice(cut + 1)];
}

/**
 * The world, dashed, with the part a tree comes from filled, and Israel's
 * pin. The words above it say the same, so screen readers skip it. It is a
 * map: it does not mirror.
 */
export function OriginMap({ region }: { region: OriginRegion }) {
  const clip = useId();
  const { land, mark, label, israelAbove } = REGIONS[region];
  return (
    <svg
      className={styles.map}
      viewBox="-20 -1.125 366 179"
      aria-hidden="true"
      focusable="false"
      direction="ltr"
    >
      <clipPath id={clip}>
        <polygon points={land} />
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
      {/* The paper's grain on what is filled, as on the trees. */}
      <g clipPath={`url(#${clip})`} className={styles.grain}>
        <clipPath id={`${clip}-land`}>
          <path d={AFRICA_EUROPE_ASIA} clipRule="evenodd" />
          <path d={AUSTRALIA} />
          <path d={SOUTH_AMERICA} transform="translate(70 89)" />
        </clipPath>
        <image
          href="/map/paper-grain.png"
          x="-20"
          y="-10"
          width="393"
          height="393"
          clipPath={`url(#${clip}-land)`}
        />
      </g>
      {mark ? (
        <g transform={`translate(${mark[0]} ${mark[1]})`}>
          <circle r="9.85" className={styles.sun} />
          <circle r="3.76" className={styles.dot} />
        </g>
      ) : null}
      <g transform={`translate(${ISRAEL[0] - 8.9} ${ISRAEL[1] - 23.3})`}>
        <path
          className={styles.pin}
          d="M 8.9 23.3 C 8.9 23.3 0 12.8 0 8.9 C 0 3.9 3.9 0 8.9 0 C 13.9 0 17.8 3.9 17.8 8.9 C 17.8 12.8 8.9 23.3 8.9 23.3 Z"
        />
        <circle cx="8.9" cy="8.9" r="3.42" className={styles.sun} />
      </g>
      <text
        className={styles.label}
        x={israelAbove ? ISRAEL[0] : 223}
        y={israelAbove ? 35 : 59.9}
      >
        {t.collection.israel}
      </text>
      <text className={styles.label}>
        {twoLines(t.collection.regions[region]).map((line, n) => (
          <tspan key={line} x={label[0]} y={label[1] + n * 16}>
            {line}
          </tspan>
        ))}
      </text>
    </svg>
  );
}
