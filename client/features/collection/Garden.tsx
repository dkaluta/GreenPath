import { useEffect, useRef } from "react";
import type { Rarity } from "@shared/rarity";
import { Link } from "react-router";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { fill, formatNumber } from "../walks/format";
import { treeWidth, type FoundTree } from "./gardenTrees";
import { KINDS, type TreeKind } from "./kinds";
import { speciesName } from "./species";
import { TreeArt } from "./TreeArt";
import styles from "./Garden.module.css";

/*
 * "הגינה שלי" (Figma "Ready for dev", 1058:984): the garden of trees the
 * person has checked, the tabs for each kind of tree, and the list of
 * trees, one row each. CollectionPage puts them together.
 */

/** As tall as the Figma draws them: found trees, and outlines to find. */
const FOUND_HEIGHT = 206;
const TO_FIND_HEIGHT: Partial<Record<TreeKind, number>> = {
  eucalyptus: 222,
  palm: 220,
};
const TO_FIND_DEFAULT_HEIGHT = 186;

/**
 * The garden: a tree for each one found, newest first from the start side,
 * then the kinds still to find as dashed outlines, standing on the ground
 * line. The crowns overlap a little, as the Figma's do; it scrolls
 * sideways.
 */
export function Garden({
  trees,
  toFind,
  label,
  selected = null,
  onSelect,
}: {
  trees: FoundTree[];
  toFind: TreeKind[];
  label: string;
  /** The tree tapped, by its key, or the kind to find: lit, and in view. */
  selected?: string | null;
  /** Makes the trees buttons, choosing (or letting go of) one. */
  onSelect?: (key: string | null) => void;
}) {
  const lit = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    lit.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selected]);
  const drawn = [
    ...trees.map((tree) => ({
      key: tree.key,
      kind: tree.kind,
      dashed: false,
      label: speciesName(tree.species),
      height: FOUND_HEIGHT,
    })),
    ...toFind.map((kind) => ({
      key: kind,
      kind,
      dashed: true,
      label: `${t.collection.kinds[kind]}, ${t.collection.garden.toFind}`,
      height: TO_FIND_HEIGHT[kind] ?? TO_FIND_DEFAULT_HEIGHT,
    })),
  ];
  return (
    <div className={styles.garden} role="group" aria-label={label}>
      <div className={styles.gardenScroll}>
        {/* The trees' row, as wide as they are: it scrolls. */}
        <div className={styles.gardenRow}>
          {drawn.map((tree, index) => {
            const width = treeWidth(tree.kind, tree.height);
            const before = drawn[index - 1];
            const overlap = before
              ? Math.min(width, treeWidth(before.kind, before.height)) * 0.3
              : 0;
            const place = {
              ...(index > 0 && { marginInlineStart: `${-overlap / 16}rem` }),
              // Each stands in front of the next, as the Figma's.
              zIndex: drawn.length - index,
            };
            const art = (
              <TreeArt
                kind={tree.kind}
                height={tree.height}
                dashed={tree.dashed}
                grain
              />
            );
            // Behind a dashed outline, the paper: it hides the trees behind.
            const inside = (
              <TreeArt
                kind={tree.kind}
                height={tree.height}
                className={selected === tree.key ? styles.lit : styles.paper}
              />
            );
            const treeClass = tree.dashed
              ? styles.gardenTree
              : `${styles.gardenTree} ${styles.found}`;
            if (!onSelect)
              return (
                <span
                  key={tree.key}
                  className={treeClass}
                  style={place}
                  aria-hidden="true"
                >
                  {tree.dashed ? inside : null}
                  {art}
                </span>
              );
            const on = selected === tree.key;
            return (
              <button
                key={tree.key}
                ref={on ? lit : undefined}
                type="button"
                className={`${treeClass} ${styles.tree}`}
                style={place}
                aria-pressed={on}
                aria-label={tree.label}
                onClick={() => onSelect(on ? null : tree.key)}
              >
                {tree.dashed ? inside : null}
                {on && !tree.dashed ? (
                  <span className={styles.litFound}>{art}</span>
                ) : (
                  art
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * A tab for each kind of tree, as the Figma's: "all" with the number of
 * trees, then each kind's drawing with a yellow badge of how many, grey
 * until one is found. The chosen one is underlined; they scroll sideways.
 */
export function KindTabs({
  total,
  counts,
  selected,
  onSelect,
}: {
  total: number;
  counts: Map<TreeKind, number>;
  selected: TreeKind | null;
  onSelect: (kind: TreeKind | null) => void;
}) {
  // A kind chosen in the garden above: its tab comes into view.
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabs.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);
  return (
    <div
      ref={tabs}
      className={styles.tabs}
      role="group"
      aria-label={t.collection.garden.kindsLabel}
    >
      <button
        type="button"
        className={styles.tab}
        aria-pressed={selected === null}
        aria-label={`${t.collection.garden.all}, ${formatNumber(total)}`}
        onClick={() => onSelect(null)}
      >
        <span className={styles.tabTop}>
          <span className={styles.total}>{formatNumber(total)}</span>
        </span>
        <span className={styles.tabLabel}>{t.collection.garden.all}</span>
      </button>
      {KINDS.map((kind) => {
        const count = counts.get(kind) ?? 0;
        const label = t.collection.kinds[kind];
        return (
          <button
            key={kind}
            type="button"
            className={count > 0 ? styles.tab : `${styles.tab} ${styles.none}`}
            aria-pressed={selected === kind}
            aria-label={`${label}, ${formatNumber(count)}`}
            onClick={() => onSelect(kind)}
          >
            <span className={styles.tabTop}>
              <TreeArt kind={kind} height={30} />
            </span>
            {count > 0 ? (
              <span className={styles.badge}>{formatNumber(count)}</span>
            ) : null}
            <span className={styles.tabLabel}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

const shortDate = new Intl.DateTimeFormat(LANG, {
  day: "numeric",
  month: "numeric",
});

/** One row per tree: its kind's drawing, name, when and where; to its page. */
export function TreeList({ trees }: { trees: FoundTree[] }) {
  return (
    <ul className={styles.list}>
      {trees.map((tree) => {
        const date = shortDate.format(new Date(tree.at));
        return (
          <li key={tree.key}>
            <Link
              to={`/garden/${encodeURIComponent(tree.species)}`}
              className={styles.row}
            >
              <span className={styles.rowArt}>
                <TreeArt kind={tree.kind} height={47} />
              </span>
              <span className={styles.rowText}>
                <span className={styles.rowName} dir="auto">
                  {speciesName(tree.species)}
                </span>
                <span className={styles.rowDetail}>
                  {tree.street
                    ? fill(t.collection.garden.verified, {
                        date,
                        street: tree.street,
                      })
                    : fill(t.collection.garden.verifiedNoStreet, { date })}
                </span>
              </span>
              {tree.rarity ? <RareBadge rarity={tree.rarity} /> : null}
              <Chevron />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A rare tree's badge (shared/rarity.ts): the map's sparkle and "rare", in
 * the sun yellow; screen readers hear why it is rare.
 */
export function RareBadge({ rarity }: { rarity: Rarity }) {
  const label = fill(t.collection.garden.rareLabel, {
    why: t.map.tree.rare[rarity],
  });
  return (
    <span className={styles.rare} role="img" aria-label={label} title={label}>
      <span aria-hidden="true">✦ {t.collection.garden.rare}</span>
    </span>
  );
}

/** The Figma's "<": to the row's page, pointing to the end side. */
export function Chevron() {
  return (
    <svg
      className={styles.chevron}
      viewBox="0 0 10 16"
      width="10"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 3l5 5-5 5" />
    </svg>
  );
}
