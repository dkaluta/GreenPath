import { rarityFrom, type Rarity } from "@shared/rarity";
import type { Lang } from "../../lib/i18n/languages";
import type { Strings } from "../../lib/i18n/strings";
import type { LngLat } from "./overlays";
import { treePageUrl } from "./style";

/*
 * A street tree tapped on the map: what the tree tiles carry about it
 * (scripts/country/tree-tiles.ts), and the words the web and the phone
 * show for it. No browser code, so the phone app uses it too.
 */

export type MapTree = {
  /** Its מזעץ (a Plus Code), when the national database has one. */
  id: string | null;
  position: LngLat;
  /** Species in Hebrew and in Latin, as the database has them. */
  he: string | null;
  la: string | null;
  canopyM2: number | null;
  heightM: number | null;
  source: "survey" | "canopy";
  /** Why it is a rare tree, if it is one (shared/rarity.ts). */
  rare: Rarity | null;
  /** One of demo mode's made-up trees (shared/demo.ts). */
  demo?: boolean;
};

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;

/** A tile feature's properties as a tree, or null if it is not one. */
export function treeFromFeature(
  properties: Record<string, unknown> | null | undefined,
  position: LngLat,
): MapTree | null {
  if (!properties || !("source" in properties)) return null;
  return {
    id: text(properties.id),
    position,
    he: text(properties.he),
    la: text(properties.la),
    canopyM2: number(properties.canopy),
    heightM: number(properties.height),
    source: properties.source === "canopy" ? "canopy" : "survey",
    rare: rarityFrom(properties.rare),
    ...(properties.demo === true ? { demo: true } : {}),
  };
}

const fill = (template: string, n: number) =>
  template.replace("{n}", String(n));

/**
 * The tree's name, its Latin name if that is different, a line of facts,
 * and why it is rare, if it is and the person has `verified` it: until
 * then the card must not give it away.
 */
export function describeTree(
  tree: MapTree,
  words: Strings["map"]["tree"],
  lang: Lang,
  verified: readonly string[] = [],
): {
  title: string;
  latin: string | null;
  rare: string | null;
  facts: string;
  url: string | null;
} {
  const local = lang === "he" ? tree.he : null;
  const title = local ?? tree.la ?? tree.he ?? words.unknown;
  const latin = tree.la && tree.la !== title ? tree.la : null;
  const facts = [
    tree.heightM ? fill(words.height, Math.round(tree.heightM)) : null,
    tree.canopyM2 ? fill(words.canopy, Math.round(tree.canopyM2)) : null,
    tree.source === "canopy" ? words.fromAir : words.surveyed,
  ]
    .filter(Boolean)
    .join(" · ");
  // A demo tree has no page in the national database.
  const url = tree.id && !tree.demo ? treePageUrl(tree.id) : null;
  const rare =
    tree.rare && tree.id && verified.includes(tree.id)
      ? words.rare[tree.rare]
      : null;
  return { title, latin, rare, facts, url };
}
