import type { TreeKind } from "@client/features/collection/kinds";
import {
  Image,
  type ColorValue,
  type ImageStyle,
  type StyleProp,
} from "react-native";
import { ART, type ArtName } from "./images";

/*
 * The Figma's one-colour drawings (scripts/app-art.ts), tinted: the same
 * picture in the map's brown by day and its sage at night, or yellow over
 * a photo. Drawn at a height, as wide as the drawing is.
 */

export function Art({
  name,
  height,
  color,
  style,
}: {
  name: ArtName;
  height: number;
  color: ColorValue;
  style?: StyleProp<ImageStyle>;
}) {
  const source = Image.resolveAssetSource(ART[name]);
  const width =
    source?.width && source.height
      ? (source.width / source.height) * height
      : height;
  return (
    <Image
      source={ART[name]}
      accessibilityIgnoresInvertColors
      style={[{ width, height, tintColor: color }, style]}
    />
  );
}

/** A kind's tree, filled, or as a dashed outline when it is still to find. */
export function TreeArt({
  kind,
  dashed = false,
  ...props
}: {
  kind: TreeKind;
  dashed?: boolean;
  height: number;
  color: ColorValue;
  style?: StyleProp<ImageStyle>;
}) {
  return <Art name={`tree-${kind}${dashed ? "-dashed" : ""}`} {...props} />;
}
