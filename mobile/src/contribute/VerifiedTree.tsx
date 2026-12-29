import { KINDS, type TreeKind } from "@client/features/collection/kinds";
import { useEffect, useState, type ReactNode } from "react";
import { Image, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "@/theme/type";
import Animated, {
  FadeIn,
  FadeOut,
  useReducedMotion,
  ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art, TreeArt } from "@/art/TreeArt";
import { t } from "@/lib/i18n";
import { palette } from "@/theme/colors";

/*
 * The photo just sent, darkened, with a yellow tree over it (Figma "Ready
 * for dev", 1058:1179, "אנימציית טעינת תמונה מאומתת"). While the report is
 * saving, the tree changes from kind to kind every 0.43 s, as the Figma's
 * animation does, with the logo below; once saved it settles on the kind
 * of tree that was reported. Under Reduce Motion the tree stands still.
 *
 * Always dark, like the camera, so the yellow is the same in either theme.
 */

/** Each kind shows this long, as the Figma's frames do (0.4 s and a 0.03 s change). */
const STEP_MS = 430;
const YELLOW = palette.sun;

export function VerifiedTree({
  photo,
  kind,
  status,
  logo = true,
  children,
}: {
  /** The photo, a file:// uri. */
  photo: string | null;
  /** The reported tree's kind once saved; while saving, null. */
  kind: TreeKind | null;
  /** Read out while saving. */
  status?: string;
  /** The logo under the tree while saving; off while a check compares. */
  logo?: boolean;
  /** Under the tree once saved: the words and the way back. */
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const saving = kind === null;
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!saving || still) return;
    const timer = setInterval(
      () => setIndex((i) => (i + 1) % KINDS.length),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, [saving, still]);
  const shown = kind ?? KINDS[still ? KINDS.length - 1 : index]!;
  const treeHeight = Math.round(height * (saving ? 0.36 : 0.3));

  return (
    <View style={styles.screen}>
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, styles.scrim]} />

      <View
        style={[
          styles.body,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View
          style={[styles.stage, { height: treeHeight }]}
          accessible={saving}
          accessibilityRole={saving ? "progressbar" : undefined}
          accessibilityLabel={saving ? status : undefined}
        >
          <Animated.View
            key={shown}
            entering={
              saving
                ? FadeIn.duration(90)
                : ZoomIn.springify().damping(12).stiffness(160)
            }
            exiting={saving ? FadeOut.duration(60) : undefined}
            style={styles.tree}
          >
            <TreeArt kind={shown} height={treeHeight} color={YELLOW} />
          </Animated.View>
        </View>

        {!saving ? (
          <Animated.View
            entering={FadeIn.delay(250).duration(300)}
            style={styles.content}
          >
            {children}
          </Animated.View>
        ) : logo ? (
          <View
            style={[styles.logo, { bottom: insets.bottom + 28 }]}
            accessibilityElementsHidden
          >
            <Art name="splash-crown" height={22} color={YELLOW} />
            <Text style={styles.logoText}>{t.appName}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  scrim: { backgroundColor: "rgba(0, 0, 0, 0.55)" },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 28,
  },
  stage: { alignItems: "center", justifyContent: "flex-end" },
  tree: { alignItems: "center", justifyContent: "flex-end" },
  logo: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  logoText: { color: YELLOW, fontSize: 13, fontWeight: "700" },
  content: { alignItems: "center", gap: 12, alignSelf: "stretch" },
});
