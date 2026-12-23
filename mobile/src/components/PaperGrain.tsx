import PaperGrainImage from "@client/public/map/paper-grain.png";
import { GRAIN_TILE, type GrainLayer } from "@client/features/map/grain";
import { forwardRef, useImperativeHandle, useState } from "react";
import { Image, StyleSheet, View } from "react-native";

export { GRAIN_TILE };

export type PaperGrainHandle = {
  /** Place the two grains (grain.ts, followGrain). */
  moveTo(layers: readonly GrainLayer[]): void;
};

/** Until moved: the one grain, at the Figma's size. */
const STILL: readonly GrainLayer[] = [
  { x: 0, y: 0, size: GRAIN_TILE, opacity: 1 },
];

/**
 * Ready for dev's "Noise & Texture": black grain at 33% in overlay blend,
 * filling its parent. Over the map (Figma 1058:783 and its copies) and the
 * garden (1058:1178), as on the web (client/features/map/MapView.module.css,
 * features/collection/Garden.module.css). It is printed on what it covers:
 * put inside what scrolls, it scrolls with it, and over the map, MapView
 * pans and zooms it with the map (moveTo): two grains a zoom step apart,
 * the second faded over the first. Tiles side by side, one more each way
 * than cover it, so a shift never shows an edge: Image's own "repeat"
 * would tile at the picture's size, coarser than the Figma's grain.
 * `opacity` is lower at night in the garden, as the web's. `blend: false`
 * draws it plainly, for Android over the map (MapView).
 */
export const PaperGrain = forwardRef<
  PaperGrainHandle,
  { opacity?: number; blend?: boolean }
>(function PaperGrain({ opacity = 0.33, blend = true }, ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [layers, setLayers] = useState(STILL);
  useImperativeHandle(ref, () => ({ moveTo: setLayers }));
  return (
    <View
      style={[styles.cover, blend && styles.blend, { opacity }]}
      pointerEvents="none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
    >
      {layers.map((layer, i) =>
        layer.opacity > 0 ? (
          <Tiles
            key={i}
            layer={layer}
            width={size.width}
            height={size.height}
          />
        ) : null,
      )}
    </View>
  );
});

/** One grain: tiles of `layer.size`, shifted by its offset. */
function Tiles({
  layer,
  width,
  height,
}: {
  layer: GrainLayer;
  width: number;
  height: number;
}) {
  const across = Math.ceil(width / layer.size) + 1;
  const down = Math.ceil(height / layer.size) + 1;
  return (
    <View
      style={[
        styles.layer,
        {
          opacity: layer.opacity,
          transform: [
            { translateX: layer.x - layer.size },
            { translateY: layer.y - layer.size },
          ],
        },
      ]}
    >
      {Array.from({ length: (across + 1) * (down + 1) }, (_, i) => (
        <Image
          key={i}
          source={PaperGrainImage}
          resizeMode="stretch"
          style={{
            position: "absolute",
            width: layer.size,
            height: layer.size,
            left: (i % (across + 1)) * layer.size,
            top: Math.floor(i / (across + 1)) * layer.size,
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
    // The tiles are placed by `left` and `top` from the shifted corner. In
    // Hebrew and Arabic, right to left, React Native swaps left for right,
    // so they ran off the other way from the shift and left the rest of
    // the map bare: a straight seam down it, darker past it, that moved
    // as the map did. The grain has no reading direction.
    direction: "ltr",
  },
  blend: { mixBlendMode: "overlay" },
  layer: { position: "absolute", top: 0, left: 0 },
});
