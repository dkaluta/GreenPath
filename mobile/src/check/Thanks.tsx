import { kindFor } from "@client/features/collection/kinds";
import { tilesForView } from "@client/features/map/treesToVerify";
import { pointsFor } from "@shared/points";
import type { Rarity } from "@shared/rarity";
import { NOTE_MAX_LENGTH } from "@shared/schemas/note";
import type { Award } from "@shared/schemas/points";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TreeArt } from "@/art/TreeArt";
import { BrandGlass } from "@/components/Brand";
import { getNotes, saveNote } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fill, t } from "@/lib/i18n";
import { formatNumber } from "@/lib/numbers";
import { MapView, type LngLat } from "@/map/MapView";
import { MAP_COLORS } from "@/map/style";
import { useTreesToVerify } from "@/map/useTreesToVerify";
import { paneColors } from "@/theme/colors";
import { brandFace, BRAND_FONT, Text } from "@/theme/type";
import { PaneButton, QuietButton } from "./PaneButton";
import { Plate, Score, type CardColors } from "./Score";

/** What a saved check passes on. */
export type Checked = {
  tree: { id: string; species: string; lat: number; lng: number };
  /** Why the tree is rare, if it turned out to be. */
  rarity: Rarity | null;
  /** What it earned; null when the server gave no score. */
  award: Award | null;
};

/** Brown with yellow on it; a rare tree's the other way round. */
const PLAIN: CardColors = {
  mark: paneColors.sun,
  onMark: paneColors.ink,
  words: paneColors.light,
};
const RARE: CardColors = {
  mark: paneColors.brown,
  onMark: paneColors.sun,
  words: paneColors.ink,
};

/**
 * Degrees around the tree: a street or so across, the web's zoom of 17. Low,
 * so the width sets the zoom, and the tree is in the middle of the strip of
 * map over the card however little is left of it.
 */
const AROUND = { lng: 0.0011, lat: 0.0002 };
/** Degrees around it whose trees show too. */
const SEEN = 0.0015;
/** How long "the note was saved" shows before the card goes on. */
const SAVED_MS = 900;
/** The card is taken to have its size after this long without a change. */
const SETTLED_MS = 250;
/** The keyboard and the card over it take this long to settle. */
const KEYBOARD_MS = 400;

/**
 * The card after a check (Figma 1860:2421; a rare tree's, 1860:2575), the
 * web's ThanksPage, over the map with the tree on it. Only here does the
 * tree show what it is and what it was worth, one step at a time (Score).
 * The box is for a note of the person's own, which nobody else ever sees;
 * one they wrote on this tree before is there to change.
 */
export function Thanks({
  checked: { tree, rarity, award },
  onNext,
}: {
  checked: Checked;
  /** The level-up screen, or back to the walk. */
  onNext: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 704;
  const colors = rarity ? RARE : PLAIN;
  const typing = useKeyboardShown();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // The keyboard makes the card shorter: the box, the last thing in it, is
  // brought back into view once the card has settled.
  useEffect(() => {
    if (!typing) return;
    const timer = setTimeout(() => scroll.current?.scrollToEnd(), KEYBOARD_MS);
    return () => clearTimeout(timer);
  }, [typing]);
  // How much of the map the card covers. The map waits until the card has
  // its size: the note's box comes a moment later, and the camera cannot
  // move before the map is there.
  const [covered, setCovered] = useState<number | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  useEffect(() => {
    if (covered === null || mapOpen) return;
    const timer = setTimeout(() => setMapOpen(true), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [covered, mapOpen]);

  const { id, lng, lat } = tree;
  const fit = useMemo<LngLat[]>(
    () => [
      [lng - AROUND.lng, lat - AROUND.lat],
      [lng + AROUND.lng, lat + AROUND.lat],
    ],
    [lng, lat],
  );
  // The trees around it, by the home map's rules, so nothing seems to vanish.
  const tiles = useMemo(
    () => tilesForView([lng - SEEN, lat - SEEN, lng + SEEN, lat + SEEN]),
    [lng, lat],
  );
  const around = useTreesToVerify(tiles);
  const verify = useMemo(
    () => ({
      trees: around.some((other) => other.id === id)
        ? around
        : [...around, { id, position: [lng, lat] as LngLat }],
      cluster: true,
      next: id,
    }),
    [around, id, lng, lat],
  );

  const { session } = useAuth();
  const queryClient = useQueryClient();
  const notesKey = ["notes", session?.user.id];
  const notes = useQuery({
    queryKey: notesKey,
    queryFn: ({ signal }) => getNotes(signal),
    enabled: session !== null,
  });
  const kept =
    notes.data?.notes.find((note) => note.tree_id === id)?.text ?? "";
  // Null until they write: what they wrote on this tree before, if anything.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? kept;
  const save = useMutation({
    mutationFn: () =>
      saveNote(id, { text: text.trim(), species: tree.species || null }),
    onSuccess: () => {
      Keyboard.dismiss();
      void queryClient.invalidateQueries({ queryKey: notesKey });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      AccessibilityInfo.announceForAccessibility(t.notes.saved);
    },
  });
  // Seen for a moment, then on: the phone has no toast to leave behind.
  const saved = save.isSuccess;
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(onNext, SAVED_MS);
    return () => clearTimeout(timer);
    // Once, when it is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const ink = { color: colors.words };
  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      {covered === null || !mapOpen ? null : (
        <MapView
          fit={fit}
          verify={verify}
          padding={{ top: insets.top, bottom: covered }}
        />
      )}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.above}
        pointerEvents="box-none"
      >
        <BrandGlass
          tone={rarity ? "light" : "dark"}
          tintColor={rarity ? paneColors.sun : paneColors.brown}
          solidColor={rarity ? paneColors.sun : paneColors.brown}
          onLayout={(event) => {
            // Not while the keyboard squeezes it: the map stays put.
            if (!typing) {
              const tall = event.nativeEvent.layout.height;
              setCovered(tall + Math.max(10, insets.bottom) + 12);
            }
          }}
          style={[
            styles.card,
            {
              // A strip of map with the tree stays above the card; over the
              // keyboard there is no room for one.
              marginTop: insets.top + (typing ? 12 : 120),
              marginBottom: typing ? 10 : Math.max(10, insets.bottom),
              paddingTop: compact ? 20 : 30,
              paddingBottom: compact ? 14 : 22,
            },
          ]}
        >
          {/* On a short screen this scrolls and the buttons stay in sight. */}
          <ScrollView
            ref={scroll}
            style={styles.scroll}
            contentContainerStyle={styles.content}
            alwaysBounceVertical={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={false}
          >
            <TreeArt
              kind={kindFor({ latin: tree.species })}
              height={compact ? 55 : 79}
              color={colors.mark}
            />
            <Text
              style={[styles.title, { color: colors.mark }]}
              accessibilityRole="header"
            >
              {rarity ? t.notes.rare : t.notes.thanks}
            </Text>
            {tree.species ? null : (
              <Text style={[styles.unnamed, ink]}>{t.notes.unnamed}</Text>
            )}
            {award ? (
              <Score award={award} colors={colors} compact={compact} />
            ) : (
              <Plate colors={colors}>
                {fill(t.notes.points, {
                  count: formatNumber(pointsFor(rarity)),
                })}
              </Plate>
            )}

            {notes.data ? (
              <View style={styles.memory}>
                <Text style={[styles.small, ink]}>{t.notes.prompt}</Text>
                <View style={[styles.box, { borderColor: colors.words }]}>
                  <TextInput
                    value={text}
                    onChangeText={setDraft}
                    editable={!save.isPending && !saved}
                    multiline
                    maxLength={NOTE_MAX_LENGTH}
                    accessibilityLabel={t.notes.prompt}
                    accessibilityHint={t.notes.private}
                    placeholder={t.notes.placeholder}
                    placeholderTextColor={`${colors.words}cc`}
                    selectionColor={colors.mark}
                    style={[
                      styles.input,
                      ink,
                      BRAND_FONT && { fontFamily: brandFace(false) },
                    ]}
                  />
                </View>
                <Text style={[styles.small, ink]}>{t.notes.private}</Text>
              </View>
            ) : null}
          </ScrollView>

          {save.isError || saved ? (
            <Text
              style={[styles.status, ink]}
              accessibilityRole={saved ? undefined : "alert"}
            >
              {saved ? t.notes.saved : t.notes.failed}
            </Text>
          ) : null}
          <View style={[styles.actions, { marginTop: compact ? 14 : 22 }]}>
            {notes.data ? (
              <PaneButton
                label={t.notes.save}
                color={colors.mark}
                ink={colors.onMark}
                height={44}
                busy={save.isPending}
                disabled={saved || !text.trim() || text.trim() === kept}
                onPress={() => save.mutate()}
                style={styles.action}
              />
            ) : null}
            <QuietButton
              label={t.notes.close}
              ink={colors.words}
              onPress={onNext}
              style={styles.action}
            />
          </View>
        </BrandGlass>
      </KeyboardAvoidingView>
    </View>
  );
}

function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(
      ios ? "keyboardWillShow" : "keyboardDidShow",
      () => setShown(true),
    );
    const hide = Keyboard.addListener(
      ios ? "keyboardWillHide" : "keyboardDidHide",
      () => setShown(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

const styles = StyleSheet.create({
  // The map's land, until it has drawn.
  screen: { flex: 1, backgroundColor: MAP_COLORS.land },
  above: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 18 },
  // Figma: 357 wide, 31 corners, 30/21/22 around.
  card: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 357,
    flexShrink: 1,
    paddingHorizontal: 21,
    borderRadius: 31,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { alignItems: "center" },
  title: {
    marginTop: 8,
    fontSize: 24,
    lineHeight: 31,
    fontWeight: "500",
    textAlign: "center",
  },
  unnamed: {
    marginTop: 6,
    fontSize: 16,
    lineHeight: 20,
    textAlign: "center",
  },
  memory: { alignSelf: "stretch", marginTop: 20 },
  small: { fontSize: 14, lineHeight: 17, textAlign: "left" },
  box: {
    height: 94,
    marginTop: 9,
    marginBottom: 6,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 10,
  },
  input: {
    flex: 1,
    padding: 12,
    paddingTop: 12,
    fontSize: 18,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  status: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 18,
    textAlign: "center",
  },
  actions: { flexDirection: "row", alignItems: "center", gap: 12 },
  action: { flex: 1 },
});
