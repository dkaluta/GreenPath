import { KINDS, type TreeKind } from "@client/features/collection/kinds";
import type { Rank } from "@client/features/collection/progress";
import {
  COLLECT_MS,
  moveInto,
  STAND_MS,
} from "@client/features/verifications/collect";
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import { Image, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "@/theme/type";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ART } from "@/art/images";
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
/** The drawing in the avatar, as the web's (Avatar.module.css). */
const AVATAR_TREE = 28;

export function VerifiedTree({
  photo,
  kind,
  status,
  logo = true,
  me = null,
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
  /**
   * The person's rank: their avatar stands at the top, and the tree that was
   * found shrinks into it (client/features/verifications/collect.ts).
   */
  me?: Rank | null;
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
  const treeHeight = Math.round(height * (saving || me ? 0.36 : 0.3));
  const stage = useRef<ComponentRef<typeof View>>(null);
  const avatar = useRef<ComponentRef<typeof View>>(null);
  /** From 0, where the tree stands, to 1, in the avatar. */
  const taken = useSharedValue(0);
  const move = useSharedValue({ x: 0, y: 0, scale: 1 });
  const collecting = me !== null && !saving && !still && children == null;
  useEffect(() => {
    if (!collecting) return;
    const timer = setTimeout(() => {
      stage.current?.measureInWindow((x, y, width, high) =>
        avatar.current?.measureInWindow((ax, ay, side) => {
          const from = { x, y, width, height: high };
          move.value = moveInto(from, {
            x: ax + (side - AVATAR_TREE) / 2,
            y: ay + (side - AVATAR_TREE) / 2,
            width: AVATAR_TREE,
            height: AVATAR_TREE,
          });
          taken.value = withTiming(1, {
            duration: COLLECT_MS,
            easing: Easing.bezier(0.5, 0, 0.2, 1),
          });
        }),
      );
    }, STAND_MS);
    return () => clearTimeout(timer);
  }, [collecting, move, taken]);
  const flying = useAnimatedStyle(() => ({
    transform: [
      { translateX: move.value.x * taken.value },
      { translateY: move.value.y * taken.value },
      { scale: 1 + (move.value.scale - 1) * taken.value },
    ],
  }));
  // Yellow over the photo, brown in the avatar: one tree fades over the other.
  const brown = useAnimatedStyle(() => ({ opacity: taken.value }));
  const rankTree = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - 2 * taken.value),
  }));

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

      {me ? (
        // Figma 1841:4732: sky, 63 down and 42 in from the end.
        <View
          ref={avatar}
          style={[styles.me, { top: insets.top + 9 }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Image
            source={ART["profile-rock"]}
            tintColor={palette.skySolid}
            style={styles.rock}
            resizeMode="contain"
          />
          <Animated.Image
            source={ART[`rank-${me.key}`]}
            tintColor={palette.tint}
            style={[styles.rank, rankTree]}
            resizeMode="contain"
          />
        </View>
      ) : null}

      <View
        pointerEvents="box-none"
        style={[
          styles.body,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <Animated.View
          ref={stage}
          style={[styles.stage, { height: treeHeight }, flying]}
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
            {collecting ? (
              <Animated.View style={[styles.brown, brown]}>
                <TreeArt
                  kind={shown}
                  height={treeHeight}
                  color={palette.tint}
                />
              </Animated.View>
            ) : null}
          </Animated.View>
        </Animated.View>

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
  me: {
    position: "absolute",
    end: 42,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 4,
    borderColor: palette.skySolid,
    alignItems: "center",
    justifyContent: "center",
  },
  rock: { position: "absolute", width: 40, height: 40 },
  rank: { width: AVATAR_TREE, height: AVATAR_TREE },
  brown: { position: "absolute", top: 0, start: 0 },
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
