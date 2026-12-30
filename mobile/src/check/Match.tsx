import { speciesNameIn } from "@client/features/collection/catalogue";
import { kindFor } from "@client/features/collection/kinds";
import { candidateNameIn } from "@client/features/verifications/candidates";
import type {
  ReferenceView,
  StopTree,
} from "@client/features/verifications/flow";
import {
  stockPhotos,
  type StockPhoto,
} from "@client/features/verifications/stockPhotos";
import type { VerificationAnswer } from "@shared/schemas/verification";
import * as Linking from "expo-linking";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TreeArt } from "@/art/TreeArt";
import { BrandGlass } from "@/components/Brand";
import { API_URL } from "@/lib/api";
import { fill, LANG, t } from "@/lib/i18n";
import { formatNumber, formatPercent } from "@/lib/numbers";
import { paneColors } from "@/theme/colors";
import { Text } from "@/theme/type";
import { PaneButton, QuietButton } from "./PaneButton";

/** The whole tree first; flow.ts, where the web lists them, is the browser's. */
const VIEWS: ReferenceView[] = ["whole", "trunk", "leaf", "fruit"];

/** The answer to send, and the species it says yes to. */
export type MatchAnswer = {
  value: Extract<VerificationAnswer, "same" | "different" | "not_sure">;
  species: string;
};

/**
 * "Is it this tree?" (Figma 1762:30762 and its views), the web's MatchPage:
 * an example of the species fills the top, with a tag for each view there is
 * a picture of, the person's own photo small beside them, opening large, and
 * the species' card over the edge; then yes / wrong / not sure. The species
 * it could be are asked about one after the other
 * (client/features/verifications/candidates.ts). Without example pictures
 * the person's photo fills the top.
 *
 * Nothing here says whether the tree is rare or what it is worth: that waits
 * for the thanks.
 */
export function Match({
  tree,
  photo,
  chosen,
  failed,
  onAnswer,
  onBack,
}: {
  /** The tree, with its `candidates`. */
  tree: StopTree;
  /** The person's photo, a file:// uri. */
  photo: string;
  /** The answer being saved. */
  chosen: VerificationAnswer | null;
  failed: boolean;
  onAnswer: (answer: MatchAnswer) => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(0);
  const [view, setView] = useState<ReferenceView>("whole");
  const [large, setLarge] = useState(false);

  const candidates = tree.candidates ?? [];
  const asked = candidates.at(at);
  const species = asked?.species ?? "";
  const last = at >= candidates.length - 1;
  const names = t.collection.species;
  const name = asked ? candidateNameIn(names, asked, LANG) : "";
  const busy = chosen !== null;

  /** "No": the next species it could be, or after the last, none of them. */
  function no() {
    if (last) return onAnswer({ value: "different", species });
    setAt(at + 1);
    setView("whole");
  }

  const stock = stockPhotos(species);
  const views = VIEWS.filter((v) => stock[v]);
  const shown = views.includes(view) ? view : views[0];
  const example: StockPhoto | undefined = shown && stock[shown];
  const sure = asked?.confidence;
  const label = sure
    ? fill(t.verify.match.identified, { percent: formatPercent(sure) })
    : t.verify.match.guideLabel;
  const option =
    candidates.length > 1
      ? fill(t.verify.match.option, {
          number: formatNumber(at + 1),
          total: formatNumber(candidates.length),
        })
      : null;

  return (
    <View style={styles.page}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(28, insets.bottom) },
        ]}
        // The picture goes up under the status bar, as the Figma's.
        contentInsetAdjustmentBehavior="never"
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.photo}>
          <Image
            // A new picture, not the last one stretched until it loads.
            key={example?.src ?? photo}
            source={{ uri: example ? `${API_URL}${example.src}` : photo }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessible
            accessibilityRole="image"
            accessibilityIgnoresInvertColors
            accessibilityLabel={
              shown
                ? fill(t.verify.match.example, {
                    view: t.verify.match.views[shown],
                  })
                : t.verify.match.yourPhoto
            }
          />
          {example ? (
            <Pressable
              onPress={() => void Linking.openURL(example.source)}
              accessibilityRole="link"
              hitSlop={10}
              style={[styles.credit, { top: insets.top + 16 }]}
            >
              <Text style={styles.creditText} numberOfLines={1}>
                {`${example.author} · ${example.licence}`}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.over}>
          <View style={styles.row}>
            <View
              style={styles.tags}
              accessibilityRole="radiogroup"
              accessibilityLabel={t.verify.match.examples}
            >
              {views.map((v) => (
                <Pressable
                  key={v}
                  onPress={() => setView(v)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: shown === v }}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  style={[styles.tag, shown === v && styles.tagOn]}
                >
                  <Text
                    style={[styles.tagText, shown === v && styles.tagTextOn]}
                  >
                    {t.verify.match.views[v]}
                  </Text>
                </Pressable>
              ))}
            </View>
            {example ? (
              <Pressable
                onPress={() => setLarge(true)}
                accessibilityRole="button"
                accessibilityLabel={t.verify.match.yourPhoto}
                style={styles.own}
              >
                <Image
                  source={{ uri: photo }}
                  style={styles.ownPhoto}
                  accessibilityIgnoresInvertColors
                />
                <View style={styles.expand}>
                  <View style={[styles.corner, styles.cornerTop]} />
                  <View style={[styles.corner, styles.cornerBottom]} />
                </View>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.card}>
            <View style={styles.tree}>
              <TreeArt
                kind={kindFor({ latin: species, hebrew: name })}
                height={79}
                color={paneColors.brown}
              />
            </View>
            <View style={styles.words}>
              <Text style={styles.label}>
                {option ? `${label} · ${option}` : label}
              </Text>
              <Text
                style={styles.name}
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                accessibilityLabel={
                  name
                    ? fill(t.verify.match.question, { species: name })
                    : t.verify.match.questionUnknown
                }
              >
                {name || t.verify.match.questionUnknown}
              </Text>
              {species && species !== name ? (
                <Text style={styles.name} accessibilityLanguage="la">
                  {species}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.answers}>
          {failed ? (
            <Text style={styles.error} accessibilityRole="alert">
              {t.verify.match.failed}
            </Text>
          ) : null}
          <PaneButton
            label={
              name
                ? fill(t.verify.match.yesSpecies, { species: name })
                : t.verify.match.yesTree
            }
            busy={chosen === "same"}
            disabled={busy}
            onPress={() => onAnswer({ value: "same", species })}
          />
          <View style={styles.others}>
            <QuietButton
              label={
                last
                  ? candidates.length > 1
                    ? t.verify.match.none
                    : t.verify.match.noOther
                  : t.verify.match.noNext
              }
              busy={chosen === "different"}
              disabled={busy}
              onPress={no}
              style={styles.other}
            />
            <QuietButton
              label={t.verify.match.notSure}
              busy={chosen === "not_sure"}
              disabled={busy}
              onPress={() => onAnswer({ value: "not_sure", species })}
              style={styles.other}
            />
          </View>
        </View>
      </ScrollView>

      {/* "< חזרה" on the sky pill, over the picture. */}
      <BrandGlass
        tone="light"
        isInteractive
        tintColor={paneColors.sky}
        solidColor={paneColors.sky}
        style={[styles.back, { top: insets.top + 12 }]}
      >
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t.nav.back}
          hitSlop={8}
          style={styles.backPress}
        >
          <Text style={styles.backText}>{`< ${t.nav.back}`}</Text>
        </Pressable>
      </BrandGlass>

      <OwnPhoto photo={photo} open={large} onClose={() => setLarge(false)} />
    </View>
  );
}

/** The photo just taken, large in a brown sheet (Figma 1762:30603). */
function OwnPhoto({
  photo,
  open,
  onClose,
}: {
  photo: string;
  open: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={open}
      onRequestClose={onClose}
      animationType="slide"
      // The system's sheet: dragged down, it closes.
      presentationStyle="pageSheet"
      allowSwipeDismissal
    >
      <View
        style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom) }]}
      >
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t.verify.capture.close}
          hitSlop={8}
          style={styles.handlePress}
        >
          <View style={styles.handle} />
        </Pressable>
        <Text style={styles.sheetTitle} accessibilityRole="header">
          {t.verify.match.yourPhoto}
        </Text>
        <Image
          source={{ uri: photo }}
          style={styles.ownLarge}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      </View>
    </Modal>
  );
}

/** The species' name to show for a tree that was named. */
export function treeName(species: string) {
  return speciesNameIn(t.collection.species, species);
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paneColors.sun },
  content: { flexGrow: 1 },
  // The picture takes the height the rest leaves, at least 288.
  photo: {
    flexGrow: 1,
    minHeight: 288,
    marginBottom: -139,
    overflow: "hidden",
    backgroundColor: paneColors.sage,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderCurve: "continuous",
  },
  credit: {
    position: "absolute",
    right: 16,
    maxWidth: "60%",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  creditText: {
    color: "#ffffff",
    fontSize: 12,
    lineHeight: 18,
    writingDirection: "ltr",
  },
  // The tags and the card: 139 points of them over the picture.
  over: { paddingHorizontal: 18 },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 64,
    marginBottom: 12,
  },
  tags: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tag: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderCurve: "continuous",
    backgroundColor: paneColors.sky,
  },
  tagOn: { backgroundColor: paneColors.brown },
  tagText: { color: paneColors.ink, fontSize: 18, lineHeight: 20 },
  tagTextOn: { color: paneColors.sun },
  own: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: "#ffffff",
  },
  ownPhoto: { width: 60, height: 60, borderRadius: 30 },
  expand: {
    position: "absolute",
    bottom: -10,
    left: -10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: paneColors.sky,
  },
  // The Figma's two corners of a frame (2007:9537).
  corner: {
    position: "absolute",
    width: 7,
    height: 7,
    borderColor: paneColors.brown,
  },
  cornerTop: { top: 9, left: 9, borderTopWidth: 1.7, borderLeftWidth: 1.7 },
  cornerBottom: {
    bottom: 9,
    right: 9,
    borderBottomWidth: 1.7,
    borderRightWidth: 1.7,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 126,
    paddingHorizontal: 12,
    paddingVertical: 16,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: paneColors.light,
  },
  tree: { width: 69, alignItems: "center" },
  words: { flex: 1 },
  label: {
    marginBottom: 4,
    color: paneColors.ink,
    fontSize: 14,
    lineHeight: 17,
    textAlign: "left",
  },
  name: {
    color: paneColors.ink,
    fontSize: 24,
    lineHeight: 27,
    fontWeight: "500",
    textAlign: "left",
  },
  answers: { marginTop: 17, marginHorizontal: 18, gap: 8 },
  others: { flexDirection: "row" },
  other: { flex: 1 },
  error: {
    color: "#a3271c",
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    textAlign: "left",
  },
  back: {
    position: "absolute",
    left: 18,
    borderRadius: 999,
    overflow: "hidden",
  },
  backPress: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  backText: { color: paneColors.ink, fontSize: 16, lineHeight: 20 },
  sheet: { flex: 1, paddingHorizontal: 16, backgroundColor: paneColors.brown },
  handlePress: {
    alignSelf: "center",
    width: 96,
    height: 40,
    alignItems: "center",
    paddingTop: 10,
  },
  handle: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: paneColors.sun,
  },
  sheetTitle: {
    marginBottom: 16,
    color: paneColors.sun,
    fontSize: 24,
    fontWeight: "500",
    textAlign: "left",
  },
  ownLarge: { flex: 1, borderRadius: 14, borderCurve: "continuous" },
});
