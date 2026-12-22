import type { CSSProperties } from "react";
import broad from "./art/tree-broad.svg";
import broadDashed from "./art/tree-broad-dashed.svg";
import columnar from "./art/tree-columnar.svg";
import columnarDashed from "./art/tree-columnar-dashed.svg";
import eucalyptus from "./art/tree-eucalyptus.svg";
import eucalyptusDashed from "./art/tree-eucalyptus-dashed.svg";
import flowering from "./art/tree-flowering.svg";
import floweringDashed from "./art/tree-flowering-dashed.svg";
import fruit from "./art/tree-fruit.svg";
import fruitDashed from "./art/tree-fruit-dashed.svg";
import other from "./art/tree-other.svg";
import otherDashed from "./art/tree-other-dashed.svg";
import palm from "./art/tree-palm.svg";
import palmDashed from "./art/tree-palm-dashed.svg";
import pine from "./art/tree-pine.svg";
import pineDashed from "./art/tree-pine-dashed.svg";
import weeping from "./art/tree-weeping.svg";
import weepingDashed from "./art/tree-weeping-dashed.svg";
import type { TreeKind } from "./kinds";
import { treeWidth } from "./gardenTrees";
import styles from "./TreeArt.module.css";

/*
 * The Figma's one-colour tree drawings ("Ready for dev", 1051:1414), one
 * per kind, from mobile/assets/art/src/. Each is a mask filled with the
 * text colour (currentColor), so the same file is brown by day and light
 * at night. The dashed ones are the same drawing as a dashed outline: a
 * kind still to find in the garden.
 */

const ART: Record<TreeKind, { filled: string; dashed: string }> = {
  broad: { filled: broad, dashed: broadDashed },
  flowering: { filled: flowering, dashed: floweringDashed },
  columnar: { filled: columnar, dashed: columnarDashed },
  fruit: { filled: fruit, dashed: fruitDashed },
  pine: { filled: pine, dashed: pineDashed },
  palm: { filled: palm, dashed: palmDashed },
  eucalyptus: { filled: eucalyptus, dashed: eucalyptusDashed },
  weeping: { filled: weeping, dashed: weepingDashed },
  other: { filled: other, dashed: otherDashed },
};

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
  const url = `url("${dashed ? art.dashed : art.filled}")`;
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
