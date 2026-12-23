import grown from "./art/rank-grown.svg";
import maturing from "./art/rank-maturing.svg";
import sapling from "./art/rank-sapling.svg";
import sprout from "./art/rank-sprout.svg";
import young from "./art/rank-young.svg";
import type { RankKey } from "./progress";

/*
 * The Figma's five stages of growth ("צמיחת העץ", 1289:442), from a sprout
 * to a grown tree, each cut to a square around its own drawing. A mask
 * filled with the text colour (currentColor), so it follows the theme.
 * Also mobile/assets/art/src/rank-*.svg, for the phones.
 */
export const RANK_ART: Record<RankKey, string> = {
  sprout,
  sapling,
  young,
  maturing,
  grown,
};
