import type { TreeKind } from "../collection/kinds";
import broad from "./art/tree-broad.svg";
import columnar from "./art/tree-columnar.svg";
import eucalyptus from "./art/tree-eucalyptus.svg";
import flowering from "./art/tree-flowering.svg";
import fruit from "./art/tree-fruit.svg";
import other from "./art/tree-other.svg";
import palm from "./art/tree-palm.svg";
import pine from "./art/tree-pine.svg";
import weeping from "./art/tree-weeping.svg";

/*
 * The nine kinds' drawings (Figma "Ready for dev", the garden's shapes),
 * copied from the phone app's cleaned SVGs (mobile/assets/art/src/). Drawn
 * as CSS masks, so they take any colour: `background-color` paints them.
 * Each is 30 units tall; `ratio` is its width over its height.
 */
export const TREE_ART: Record<TreeKind, { src: string; ratio: number }> = {
  broad: { src: broad, ratio: 23.7814 / 30 },
  flowering: { src: flowering, ratio: 22.2176 / 30 },
  columnar: { src: columnar, ratio: 8.31642 / 30 },
  fruit: { src: fruit, ratio: 19.0693 / 30 },
  pine: { src: pine, ratio: 17.0177 / 30 },
  palm: { src: palm, ratio: 19.4085 / 30 },
  eucalyptus: { src: eucalyptus, ratio: 11.8947 / 30 },
  weeping: { src: weeping, ratio: 18.88 / 30 },
  other: { src: other, ratio: 16.3814 / 30 },
};
