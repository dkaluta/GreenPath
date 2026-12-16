import PaperGrainImage from "@client/public/map/paper-grain.png";
import { forwardRef, useImperativeHandle, useState } from "react";
import { Image, StyleSheet, View } from "react-native";

/** A grain tile's side in points: the web's (MapView.module.css). */
export const GRAIN_TILE = 786;

export type PaperGrainHandle = {
  /** Shift the grain, in points within one tile (grain.ts, followGrain). */
  moveTo(x: number, y: number): void;
};

/**
 * Ready for dev's "Noise & Texture": black grain at 33% in overlay blend,
 * filling its parent. Over the map (Figma 1058:783 and its copies) and the
 * garden (1058:1178), as on the web (client/features/map/MapView.module.css,
 * features/collection/Garden.module.css). It is printed on what it covers:
 * put inside what scrolls, it scrolls with it, and over the map, MapView
 * moves it as the map pans (moveTo). Tiles of GRAIN_TILE points side by
 * side, one more each way than cover it, so a shift never shows an edge:
 * Image's own "repeat" would tile at the picture's size, coarser than the
 * Figma's grain. `opacity` is lower at night in the garden, as the web's.
 */
export const PaperGrain = forwardRef<PaperGrainHandle, { opacity?: number }>(
  function PaperGrain({ opacity = 0.33 }, ref) {
    const [size, setSize] = useState({ width: 0, height: 0 });
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    useImperativeHandle(ref, () => ({
      moveTo: (x, y) => setOffset({ x, y }),
    }));
    const across = Math.ceil(size.width / GRAIN_TILE) + 1;
    const down = Math.ceil(size.height / GRAIN_TILE) + 1;
    return (
      <View
        style={[styles.cover, { opacity }]}
        pointerEvents="none"
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setSize({ width, height });
        }}
      >
        <View
          style={{
            transform: [
              { translateX: offset.x - GRAIN_TILE },
              { translateY: offset.y - GRAIN_TILE },
            ],
          }}
        >
          {Array.from({ length: (across + 1) * (down + 1) }, (_, i) => (
            <Image
              key={i}
              source={PaperGrainImage}
              resizeMode="stretch"
              style={[
                styles.tile,
                {
                  left: (i % (across + 1)) * GRAIN_TILE,
                  top: Math.floor(i / (across + 1)) * GRAIN_TILE,
                },
              ]}
            />
          ))}
        </View>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  cover: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
    mixBlendMode: "overlay",
  },
  tile: { position: "absolute", width: GRAIN_TILE, height: GRAIN_TILE },
});
