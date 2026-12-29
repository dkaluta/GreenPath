import type { CSSProperties } from "react";
import broad from "./art/tree-broad.svg";
import broadDashed from "./art/tree-broad-dashed.svg";
import broadDashedSmall from "./art/tree-broad-dashed-small.svg";
import columnar from "./art/tree-columnar.svg";
import columnarDashed from "./art/tree-columnar-dashed.svg";
import columnarDashedSmall from "./art/tree-columnar-dashed-small.svg";
import eucalyptus from "./art/tree-eucalyptus.svg";
import eucalyptusDashed from "./art/tree-eucalyptus-dashed.svg";
import eucalyptusDashedSmall from "./art/tree-eucalyptus-dashed-small.svg";
import flowering from "./art/tree-flowering.svg";
import floweringDashed from "./art/tree-flowering-dashed.svg";
import floweringDashedSmall from "./art/tree-flowering-dashed-small.svg";
import fruit from "./art/tree-fruit.svg";
import fruitDashed from "./art/tree-fruit-dashed.svg";
import fruitDashedSmall from "./art/tree-fruit-dashed-small.svg";
import other from "./art/tree-other.svg";
import otherDashed from "./art/tree-other-dashed.svg";
import otherDashedSmall from "./art/tree-other-dashed-small.svg";
import palm from "./art/tree-palm.svg";
import palmDashed from "./art/tree-palm-dashed.svg";
import palmDashedSmall from "./art/tree-palm-dashed-small.svg";
import pine from "./art/tree-pine.svg";
import pineDashed from "./art/tree-pine-dashed.svg";
import pineDashedSmall from "./art/tree-pine-dashed-small.svg";
import weeping from "./art/tree-weeping.svg";
import weepingDashed from "./art/tree-weeping-dashed.svg";
import weepingDashedSmall from "./art/tree-weeping-dashed-small.svg";
import type { TreeKind } from "./kinds";
import { treeWidth } from "./gardenTrees";
import styles from "./TreeArt.module.css";

/*
 * The Figma's one-colour tree drawings ("Ready for dev", 1051:1414), one
 * per kind, from mobile/assets/art/src/. Each is a mask filled with the
 * text colour (currentColor), so the same file is brown by day and light
 * at night. The dashed ones are the same drawing as a dashed outline: a
 * kind still to find in the garden. At the size of an icon those lines are
 * too thin to see, so there is a bolder one for it.
 */

const ART: Record<TreeKind, { filled: string; dashed: string; small: string }> =
  {
    broad: { filled: broad, dashed: broadDashed, small: broadDashedSmall },
    flowering: {
      filled: flowering,
      dashed: floweringDashed,
      small: floweringDashedSmall,
    },
    columnar: {
      filled: columnar,
      dashed: columnarDashed,
      small: columnarDashedSmall,
    },
    fruit: { filled: fruit, dashed: fruitDashed, small: fruitDashedSmall },
    pine: { filled: pine, dashed: pineDashed, small: pineDashedSmall },
    palm: { filled: palm, dashed: palmDashed, small: palmDashedSmall },
    eucalyptus: {
      filled: eucalyptus,
      dashed: eucalyptusDashed,
      small: eucalyptusDashedSmall,
    },
    weeping: {
      filled: weeping,
      dashed: weepingDashed,
      small: weepingDashedSmall,
    },
    other: { filled: other, dashed: otherDashed, small: otherDashedSmall },
  };

/** Shorter than this, in pixels, a dashed tree has bolder dashes. */
const SMALL = 100;

/** A kind's tree, `height` pixels tall and as wide as the drawing is. */
export function TreeArt({
  kind,
  height,
  dashed = false,
  grain = false,
  className,
}: {
  kind: TreeKind;
  height: number;
  dashed?: boolean;
  /** The garden's paper grain, printed on the tree only (not dashed ones). */
  grain?: boolean;
  className?: string;
}) {
  const art = ART[kind];
  const outline = height < SMALL ? art.small : art.dashed;
  const url = `url("${dashed ? outline : art.filled}")`;
  const style: CSSProperties = {
    blockSize: `${height / 16}rem`,
    inlineSize: `${treeWidth(kind, height) / 16}rem`,
    maskImage: url,
    WebkitMaskImage: url,
  };
  return (
    <span
      aria-hidden="true"
      className={[styles.art, grain && !dashed && styles.grain, className]
        .filter(Boolean)
        .join(" ")}
      style={style}
    />
  );
}
