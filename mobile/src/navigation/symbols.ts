import type { Step } from "@client/features/routes/directions";
import type { SFSymbol } from "expo-symbols";

/**
 * The SF Symbol for a step. Turn arrows show a real-world direction, so
 * they never flip in right to left (see "Three languages" in
 * docs/00-product.markdown).
 */
export function turnSymbol(step: Step): SFSymbol {
  switch (step.kind) {
    case "depart":
      return "figure.walk";
    case "arrive":
      return step.loop
        ? "arrow.trianglehead.counterclockwise"
        : "mappin.and.ellipse";
    case "turn":
      return {
        left: "arrow.turn.up.left",
        right: "arrow.turn.up.right",
        slightLeft: "arrow.up.left",
        slightRight: "arrow.up.right",
        sharpLeft: "arrow.down.left",
        sharpRight: "arrow.down.right",
      }[step.turn] as SFSymbol;
  }
}
