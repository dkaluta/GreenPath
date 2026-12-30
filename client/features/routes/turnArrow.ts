import type { Step } from "./directions";

/** The Figma's five arrows ("חיצים", 2048:4272 to 2048:4276). */
export type TurnArrow =
  "straight" | "left" | "right" | "slight-left" | "slight-right";

const TURNS = {
  left: "left",
  right: "right",
  slightLeft: "slight-left",
  slightRight: "slight-right",
  // The Figma has no arrow of its own for a sharp turn; the words say it.
  sharpLeft: "left",
  sharpRight: "right",
} as const;

/** The arrow for a step of the walk; none at the end, which has a pin. */
export function turnArrow(step: Step): TurnArrow | null {
  if (step.kind === "arrive") return null;
  return step.kind === "turn" ? TURNS[step.turn] : "straight";
}
