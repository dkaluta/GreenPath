import PaperGrainImage from "@client/public/map/paper-grain.png";
import { Image, StyleSheet, useWindowDimensions, View } from "react-native";

/** A grain tile's side in points: the web's (MapView.module.css). */
const TILE = 786;

/**
 * Ready for dev's "Noise & Texture": black grain at 33% in overlay blend,
 * laid over what it covers, filling its parent. Over the map (Figma 1058:783
 * and its copies) and the garden (1058:1178), as on the web
 * (client/features/map/MapView.module.css, features/collection/
 * Garden.module.css). Tiles of TILE points side by side, as many as cover
 * the screen: Image's own "repeat" would tile at the picture's size,
 * coarser than the Figma's grain. `opacity` is lower at night in the
 * garden, as the web's.
 */
export function PaperGrain({ opacity = 0.33 }: { opacity?: number }) {
  const { width, height } = useWindowDimensions();
  const across = Math.ceil(width / TILE);
  const down = Math.ceil(height / TILE);
  return (
    <View style={[styles.cover, { opacity }]} pointerEvents="none">
      {Array.from({ length: across * down }, (_, i) => (
        <Image
          key={i}
          source={PaperGrainImage}
          resizeMode="stretch"
          style={[
            styles.tile,
            {
              left: (i % across) * TILE,
              top: Math.floor(i / across) * TILE,
            },
          ]}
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
    mixBlendMode: "overlay",
  },
  tile: { position: "absolute", width: TILE, height: TILE },
});
