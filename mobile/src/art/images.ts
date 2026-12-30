// Made by scripts/app-art.ts: run `node scripts/app-art.ts`, don't edit.
// Metro bundles pictures only through require().
/* eslint-disable @typescript-eslint/no-require-imports */
import type { ImageRequireSource } from "react-native";

/** One-colour drawings, to tint. */
export const ART = {
  "camera-guide":
    require("../../assets/art/camera-guide.png") as ImageRequireSource,
  "profile-rock":
    require("../../assets/art/profile-rock.png") as ImageRequireSource,
  "rank-grown":
    require("../../assets/art/rank-grown.png") as ImageRequireSource,
  "rank-maturing":
    require("../../assets/art/rank-maturing.png") as ImageRequireSource,
  "rank-sapling":
    require("../../assets/art/rank-sapling.png") as ImageRequireSource,
  "rank-sprout":
    require("../../assets/art/rank-sprout.png") as ImageRequireSource,
  "rank-young":
    require("../../assets/art/rank-young.png") as ImageRequireSource,
  "splash-crown":
    require("../../assets/art/splash-crown.png") as ImageRequireSource,
  "splash-crown-dashed":
    require("../../assets/art/splash-crown-dashed.png") as ImageRequireSource,
  "tree-broad":
    require("../../assets/art/tree-broad.png") as ImageRequireSource,
  "tree-broad-dashed":
    require("../../assets/art/tree-broad-dashed.png") as ImageRequireSource,
  "tree-columnar":
    require("../../assets/art/tree-columnar.png") as ImageRequireSource,
  "tree-columnar-dashed":
    require("../../assets/art/tree-columnar-dashed.png") as ImageRequireSource,
  "tree-eucalyptus":
    require("../../assets/art/tree-eucalyptus.png") as ImageRequireSource,
  "tree-eucalyptus-dashed":
    require("../../assets/art/tree-eucalyptus-dashed.png") as ImageRequireSource,
  "tree-flowering":
    require("../../assets/art/tree-flowering.png") as ImageRequireSource,
  "tree-flowering-dashed":
    require("../../assets/art/tree-flowering-dashed.png") as ImageRequireSource,
  "tree-fruit":
    require("../../assets/art/tree-fruit.png") as ImageRequireSource,
  "tree-fruit-dashed":
    require("../../assets/art/tree-fruit-dashed.png") as ImageRequireSource,
  "tree-other":
    require("../../assets/art/tree-other.png") as ImageRequireSource,
  "tree-other-dashed":
    require("../../assets/art/tree-other-dashed.png") as ImageRequireSource,
  "tree-palm": require("../../assets/art/tree-palm.png") as ImageRequireSource,
  "tree-palm-dashed":
    require("../../assets/art/tree-palm-dashed.png") as ImageRequireSource,
  "tree-pine": require("../../assets/art/tree-pine.png") as ImageRequireSource,
  "tree-pine-dashed":
    require("../../assets/art/tree-pine-dashed.png") as ImageRequireSource,
  "tree-weeping":
    require("../../assets/art/tree-weeping.png") as ImageRequireSource,
  "tree-weeping-dashed":
    require("../../assets/art/tree-weeping-dashed.png") as ImageRequireSource,
  "turn-left": require("../../assets/art/turn-left.png") as ImageRequireSource,
  "turn-right":
    require("../../assets/art/turn-right.png") as ImageRequireSource,
  "turn-slight-left":
    require("../../assets/art/turn-slight-left.png") as ImageRequireSource,
  "turn-slight-right":
    require("../../assets/art/turn-slight-right.png") as ImageRequireSource,
  "turn-straight":
    require("../../assets/art/turn-straight.png") as ImageRequireSource,
} as const;

export type ArtName = keyof typeof ART;
