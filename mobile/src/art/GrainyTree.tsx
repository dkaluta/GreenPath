import MaskedViewClass from "@react-native-masked-view/masked-view";
import type { ComponentType, ReactElement } from "react";
import type { TreeKind } from "@client/features/collection/kinds";
import {
  Platform,
  StyleSheet,
  View,
  type ColorValue,
  type ViewProps,
} from "react-native";
import { artWidth, TreeArt } from "@/art/TreeArt";
import { PaperGrain } from "@/components/PaperGrain";

// Its types are written against another copy of React's, which this
// workspace's React does not take as a component; the props are these.
const MaskedView = MaskedViewClass as unknown as ComponentType<
  ViewProps & { maskElement: ReactElement }
>;

/**
 * A found tree with Ready for dev's grain (Figma 1058:1178) printed on it
 * and nowhere else: the brown and the grain inside the tree's shape. The
 * grain's overlay blend needs the brown under it in the same mask, or iOS
 * blends it with nothing and it shows as plain grey. Fainter at night, as
 * the web's (client/features/collection/TreeArt.module.css).
 *
 * Android draws the tree plain: its masked view takes the mask once, before
 * the picture has loaded, so the garden came out empty.
 */
export function GrainyTree({
  kind,
  height,
  grain,
  color,
}: {
  kind: TreeKind;
  height: number;
  grain: number;
  color: ColorValue;
}) {
  if (Platform.OS === "android")
    return <TreeArt kind={kind} height={height} color={color} />;
  const width = artWidth(`tree-${kind}`, height);
  return (
    <MaskedView
      style={{ width, height }}
      maskElement={<TreeArt kind={kind} height={height} color="#000" />}
    >
      <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
      <PaperGrain opacity={grain} />
    </MaskedView>
  );
}
