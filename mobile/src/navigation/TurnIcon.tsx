import type { Step } from "@client/features/routes/directions";
import { turnArrow } from "@client/features/routes/turnArrow";
import { SymbolView } from "expo-symbols";
import type { ColorValue } from "react-native";
import { Art } from "@/art/TreeArt";
import { turnSymbol } from "@/navigation/symbols";

/**
 * The turn on the navigation screen: the Figma's arrow, as on the web, or a
 * pin at the end. Turns are real-world directions, so it never flips in
 * right to left.
 */
export function TurnIcon({
  step,
  size,
  color,
}: {
  step: Step;
  size: number;
  color: ColorValue;
}) {
  const arrow = turnArrow(step);
  return arrow ? (
    <Art name={`turn-${arrow}`} height={size} color={color} />
  ) : (
    <SymbolView
      name={turnSymbol(step)}
      size={size}
      tintColor={color}
      weight="semibold"
      style={{ width: size, height: size }}
    />
  );
}
