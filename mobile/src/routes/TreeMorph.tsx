import {
  MORPH_CELL,
  MORPH_IN_BETWEEN,
  MORPH_ORDER,
  morphCell,
} from "@client/features/routes/morphFrames";
import { useEffect, useState } from "react";
import { Image, View, type ImageRequireSource } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { colors } from "@/theme/colors";

// Made by scripts/tree-morph.ts. Metro bundles pictures only through require().
const SHEET =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("../../assets/morph/tree-morph.png") as ImageRequireSource;

/**
 * The trees melting into one another while routes load
 * (@client/features/routes/morphFrames), in the route's yellow. Under
 * Reduce Motion, one tree, still. Decorative: the text under it says what
 * is happening.
 */
export function TreeMorph() {
  const still = useReducedMotion();
  const [cell, setCell] = useState({ row: 0, col: 0 });
  useEffect(() => {
    if (still) return;
    const start = performance.now();
    let frame = 0;
    const tick = () => {
      const next = morphCell(performance.now() - start);
      setCell((was) =>
        was.row === next.row && was.col === next.col ? was : next,
      );
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [still]);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: MORPH_CELL.width,
        height: MORPH_CELL.height,
        overflow: "hidden",
      }}
    >
      <Image
        source={SHEET}
        accessibilityIgnoresInvertColors
        style={{
          position: "absolute",
          left: -cell.col * MORPH_CELL.width,
          top: -cell.row * MORPH_CELL.height,
          width: MORPH_CELL.width * (MORPH_IN_BETWEEN + 1),
          height: MORPH_CELL.height * MORPH_ORDER.length,
          tintColor: colors.sun,
        }}
      />
    </View>
  );
}
