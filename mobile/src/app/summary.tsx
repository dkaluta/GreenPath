import { speciesNameIn } from "@client/features/collection/catalogue";
import { kindFor, type TreeKind } from "@client/features/collection/kinds";
import {
  clearWalk,
  readWalk,
  shadeReport,
  summarizeWalk,
  toWalkInput,
  walkPoints,
} from "@client/features/walks/session";
import { shadeReportLines } from "@client/features/walks/shadeWords";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TreeArt } from "@/art/TreeArt";
import { PaneButton, QuietButton } from "@/check/PaneButton";
import { createWalk, getCollection } from "@/lib/api";
import { useStartAccount } from "@/lib/auth";
import { fill, LANG, t } from "@/lib/i18n";
import { formatNumber, formatPercent, plural } from "@/lib/numbers";
import { paneColors } from "@/theme/colors";
import { Text } from "@/theme/type";

/** The phone's clock and the database's may differ by this much. */
const CLOCK_SLACK_MS = 2 * 60 * 1000;

/** Up to three of the walk's trees, overlapping, as the Figma's group. */
const GROUP = [66, 58, 52];

const nameOf = (species: string | null) =>
  speciesNameIn(t.collection.species, species);
const kindOf = (species: string | null): TreeKind =>
  kindFor({ latin: species, hebrew: nameOf(species) });

/**
 * The walk that just ended (Figma 1762:28994), the web's SummaryPage: its
 * shade in a yellow circle, the title, the points it and its trees earned,
 * what was checked on it and the first kind it added to the garden. A walk
 * can end anywhere, so the title says "you arrived" only when it did reach
 * its destination.
 *
 * Opening this screen ends the walk kept on the phone
 * (client/features/walks/session.ts) and saves it with POST /api/walks. A
 * walk taken signed out is kept until they sign in from here.
 *
 * The Figma's rating of the shade is not on the phone yet.
 */
export default function SummaryScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 704;
  const { arrived } = useLocalSearchParams<{ arrived?: string }>();
  const queryClient = useQueryClient();
  const [walk] = useState(readWalk);
  // A walk to save and nobody signed in: a temporary account keeps it.
  const { session, signedOut } = useStartAccount({ enabled: walk !== null });

  const finish = useMutation({
    mutationFn: createWalk,
    onSuccess: () => {
      clearWalk();
      // Finishing a walk earns points.
      void queryClient.invalidateQueries({ queryKey: ["collection"] });
    },
  });
  const sent = useRef(false);
  const signedIn = session !== null;
  const { mutate } = finish;
  useEffect(() => {
    if (!signedIn || !walk || sent.current) return;
    sent.current = true;
    mutate(toWalkInput(walk));
  }, [signedIn, walk, mutate]);

  const collection = useQuery({
    queryKey: ["collection", session?.user.id],
    queryFn: ({ signal }) => getCollection(signal),
    enabled: signedIn,
  });

  function toMap() {
    if (router.canDismiss()) router.dismissAll();
    else router.replace("/");
  }
  const actions = (
    <View
      style={[
        styles.actions,
        { paddingBottom: Math.max(compact ? 14 : 28, insets.bottom) },
      ]}
    >
      <PaneButton
        label={t.summary.toCollection}
        height={compact ? 48 : 54}
        onPress={() => {
          toMap();
          router.push("/collection");
        }}
      />
      <QuietButton medium label={t.actions.backToMap} onPress={toMap} />
    </View>
  );

  if (!walk) {
    return (
      <View style={styles.page}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.empty}>
          <Text style={styles.muted}>{t.summary.empty}</Text>
        </View>
        {actions}
      </View>
    );
  }

  const { distance_m, shade_share } = summarizeWalk(walk);
  const { trees } = walk;
  const shadeLines = shadeReportLines(LANG, t, {
    walked: shade_share,
    ...shadeReport(walk),
  });
  // Not until the walk is saved and the garden has its latest trees, or the
  // number would jump.
  const points =
    !collection.isFetching && !finish.isPending
      ? walkPoints(walk, collection.data?.points)
      : 0;
  const finishing = finish.data?.award?.points;
  // The kinds first found on this walk, once the garden has loaded with them.
  const firsts = (collection.data?.species ?? []).filter(
    (entry) =>
      Date.parse(entry.first_collected_at) >=
        Date.parse(walk.startedAt) - CLOCK_SLACK_MS &&
      trees.some(
        (tree) => tree.answer === "same" && tree.species === entry.species,
      ),
  );
  const added = firsts[0]?.species;
  const drawn: TreeKind[] = trees.length
    ? trees.slice(0, GROUP.length).map((tree) => kindOf(tree.species))
    : ["broad"];
  const small = compact ? 0.8 : 1;

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + (compact ? 16 : 24) },
        ]}
        alwaysBounceVertical={false}
      >
        {/* The walk's shade in a yellow circle, a check at its lower end. */}
        <View style={styles.shade} accessible accessibilityRole="summary">
          <Text style={styles.walked}>
            {fill(t.summary.walked, { km: formatNumber(distance_m / 1000, 1) })}
          </Text>
          <Text style={styles.share}>
            {shade_share === null ? "–" : formatPercent(shade_share)}
          </Text>
          <Text style={styles.strong}>{t.summary.shade}</Text>
          <View style={styles.check}>
            <SymbolView
              name="checkmark"
              size={22}
              weight="semibold"
              tintColor={paneColors.sun}
            />
          </View>
        </View>

        <Text
          style={[styles.title, compact && styles.titleCompact]}
          accessibilityRole="header"
        >
          {arrived ? t.summary.arrived : t.summary.title}
        </Text>
        {shadeLines.map((line) => (
          <Text key={line} style={styles.muted}>
            {line}
          </Text>
        ))}

        {points > 0 ? (
          <View
            style={{ marginTop: compact ? 12 : 24 }}
            accessibilityLiveRegion="polite"
          >
            <Text style={styles.strong}>
              {fill(t.summary.points, { count: formatNumber(points) })}
            </Text>
            {finishing ? (
              <Text style={styles.finishing}>
                {fill(t.points.finishing, { count: formatNumber(finishing) })}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.tiles}>
          <View style={styles.tile}>
            <View style={[styles.art, { height: 76 * small }]}>
              {drawn.map((kind, i) => (
                <TreeArt
                  key={i}
                  kind={kind}
                  height={GROUP[i]! * small}
                  color={paneColors.brown}
                  style={i > 0 && styles.overlapping}
                />
              ))}
            </View>
            <Text style={styles.strong}>
              {trees.length
                ? plural(t.summary.verified, trees.length)
                : t.summary.noTrees}
              {firsts.length
                ? `${LANG === "ar" ? "،" : ","}\n${plural(t.summary.firsts, firsts.length)}`
                : null}
            </Text>
          </View>
          {added ? (
            <View style={styles.tile}>
              <View style={[styles.art, { height: 76 * small }]}>
                <TreeArt
                  kind={kindOf(added)}
                  height={70 * small}
                  color={paneColors.brown}
                />
              </View>
              <Text style={styles.strong}>{nameOf(added)}</Text>
              {/* "New tree!" at the drawing's shoulder, toward the walk's
                  own trees. */}
              <View style={styles.newTree}>
                <Text style={styles.newTreeText}>{t.summary.newTree}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {finish.isPending ? (
          <Text style={styles.muted} accessibilityLiveRegion="polite">
            {t.summary.saving}
          </Text>
        ) : null}
        {finish.isError ? (
          <View style={styles.note}>
            <Text style={styles.noteText} accessibilityRole="alert">
              {t.summary.saveFailed}
            </Text>
            <QuietButton
              medium
              label={t.summary.retry}
              onPress={() => mutate(toWalkInput(walk))}
            />
          </View>
        ) : null}
        {signedOut ? (
          <View style={styles.note}>
            <Text style={styles.noteText}>{t.summary.signIn}</Text>
            <QuietButton
              medium
              label={t.verify.signIn}
              onPress={() => router.push("/signin")}
            />
          </View>
        ) : null}
      </ScrollView>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paneColors.light },
  content: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  empty: { flex: 1, justifyContent: "center", padding: 24 },
  shade: {
    width: 160,
    height: 160,
    borderRadius: 80,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: paneColors.sun,
  },
  walked: {
    maxWidth: 128,
    color: paneColors.ink,
    fontSize: 14,
    lineHeight: 17,
    textAlign: "center",
  },
  share: {
    color: paneColors.ink,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "500",
  },
  strong: {
    color: paneColors.ink,
    fontSize: 18,
    lineHeight: 21,
    fontWeight: "500",
    textAlign: "center",
  },
  check: {
    position: "absolute",
    top: 124,
    left: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: paneColors.brown,
  },
  title: {
    marginTop: 28,
    marginBottom: 8,
    color: paneColors.ink,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "500",
    textAlign: "center",
  },
  titleCompact: {
    marginTop: 18,
    marginBottom: 4,
    fontSize: 28,
    lineHeight: 32,
  },
  muted: {
    marginTop: 4,
    color: paneColors.inkMuted,
    fontSize: 14,
    lineHeight: 18,
    textAlign: "center",
  },
  finishing: {
    color: paneColors.ink,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  // The trees checked and the kind first found, side by side.
  tiles: {
    alignSelf: "stretch",
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    marginVertical: "auto",
    paddingTop: 28,
    paddingBottom: 8,
  },
  tile: { flex: 1, alignItems: "center", gap: 12 },
  art: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
  },
  overlapping: { marginStart: -12 },
  newTree: {
    position: "absolute",
    top: -18,
    right: "50%",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    borderCurve: "continuous",
    backgroundColor: paneColors.sky,
  },
  newTreeText: { color: paneColors.ink, fontSize: 14, lineHeight: 18 },
  note: {
    alignSelf: "stretch",
    marginTop: 12,
    padding: 14,
    paddingBottom: 6,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: paneColors.sky,
  },
  noteText: {
    color: paneColors.ink,
    fontSize: 16,
    lineHeight: 21,
    textAlign: "center",
  },
  actions: { gap: 6, paddingTop: 12, paddingHorizontal: 18 },
});
