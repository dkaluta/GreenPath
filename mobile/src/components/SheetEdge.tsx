import {
  createModifier,
  presentationCornerRadius,
} from "@expo/ui/swift-ui/modifiers";
import { requireNativeView } from "expo";
import type { ViewProps } from "react-native";
import Animated, { useEvent } from "react-native-reanimated";
import type { SheetTop } from "./AboveSheet";

type SheetMove = {
  /** The sheet's top edge as drawn, in points from the top of the screen. */
  y: number;
  /** On its way in or out, not dragged or settling. */
  passing: boolean;
};

const Edge = Animated.createAnimatedComponent(
  requireNativeView<
    ViewProps & {
      active: boolean;
      onSheetMove: (event: { nativeEvent: SheetMove }) => void;
    }
  >("SheetEdge"),
);

/**
 * Keeps `sheet` (useSheetTop) on the edge of the system sheet over this
 * screen, on every frame it moves (modules/sheet-edge). Draws nothing.
 */
export function SheetEdge({
  presented,
  sheet,
}: {
  presented: boolean;
  sheet: SheetTop;
}) {
  const { top, low } = sheet;
  const onSheetMove = useEvent<SheetMove>(
    (event) => {
      "worklet";
      // Coming up from below or going away under the screen, it leaves the
      // buttons where the low sheet has them.
      top.set(event.passing ? Math.min(event.y, low) : event.y);
    },
    ["onSheetMove"],
  );
  return (
    <Edge
      pointerEvents="none"
      style={{ position: "absolute", width: 0, height: 0 }}
      active={presented}
      onSheetMove={onSheetMove as never}
    />
  );
}

/**
 * SwiftUI content of the sheet, unseen while `from` points of it or less
 * are on screen and whole from `to`: by where the sheet is drawn, so the
 * content comes and goes with it, whichever way it turns.
 */
export const revealWithSheet = (range: { from: number; to: number }) =>
  createModifier("revealWithSheet", range);

/**
 * On a phone with a square screen (no home indicator, `bottom` 0) iOS
 * rounds a sheet's top corners twice as much as its bottom ones. The same
 * radius all round there; elsewhere the system's, which follows the screen.
 */
export const evenCorners = (bottom: number) =>
  bottom === 0 ? [presentationCornerRadius(38)] : [];
