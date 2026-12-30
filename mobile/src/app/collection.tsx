import { speciesNameIn } from "@client/features/collection/catalogue";
import {
  KINDS,
  kindFor,
  type TreeKind,
} from "@client/features/collection/kinds";
import { rankFor } from "@client/features/collection/progress";
import { Button, ContentUnavailableView, Host } from "@expo/ui/swift-ui";
import type { Rarity } from "@shared/rarity";
import type { Collection } from "@shared/schemas/verification";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import {
  useMemo,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewProps,
} from "react-native";
import { font, Text } from "@/theme/type";
import MaskedViewClass from "@react-native-masked-view/masked-view";
import { artWidth, TreeArt } from "@/art/TreeArt";
import { PaperGrain } from "@/components/PaperGrain";
import { deletePhoto, getCollection } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fill, LANG, LANGUAGES, t } from "@/lib/i18n";
import { colors, radii } from "@/theme/colors";
import { m3 } from "@/android/m3";

// Its types are written against another copy of React's, which this
// workspace's React does not take as a component; the props are these.
const MaskedView = MaskedViewClass as unknown as ComponentType<
  ViewProps & { maskElement: ReactElement }
>;

const count = new Intl.NumberFormat(LANG);
const percent = new Intl.NumberFormat(LANG, { style: "percent" });

/** "סוג אחד" or "{count} סוגים". */
function plural(forms: { one: string; other: string }, n: number) {
  return fill(n === 1 ? forms.one : forms.other, { count: count.format(n) });
}

/**
 * "14.11", in the language's digits. Built by hand rather than with
 * Hermes's dates, as the walk panel's clock is.
 */
function shortDate(iso: string) {
  const date = new Date(iso);
  const day = count.format(date.getDate());
  const month = count.format(date.getMonth() + 1);
  return LANG === "en" ? `${day}/${month}` : `${day}.${month}`;
}

/** One tree the person checked: a row of the list, a tree in the garden. */
type Found = {
  key: string;
  name: string;
  kind: TreeKind;
  at: string;
  street: string | null;
  /** The person's own sent photo of this species, if any: theirs to delete. */
  photoPath: string | null;
  /** Why the tree was rare when it was found, if it was (shared/rarity.ts). */
  rarity: Rarity | null;
};

/** Every confirmation, newest first, with its species' name and kind. */
function foundTrees(data: Collection): Found[] {
  return data.species
    .flatMap((species) =>
      species.verifications.map((verification, index) => ({
        key: `${species.species}-${index}-${verification.at}`,
        name: speciesNameIn(t.collection.species, species.species),
        kind: kindFor({ latin: species.species }),
        at: verification.at,
        street: verification.street,
        photoPath: species.photo_path,
        rarity: verification.rarity ?? null,
      })),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Screen 9, "הגינה שלי" (Figma "Ready for dev", 1058:984): the trees the
 * person has checked, grown into a garden that scrolls sideways, with the
 * kinds still to find drawn as dashed outlines; tabs for each kind of tree
 * with how many of it they have; and one row per tree, newest first. Below,
 * the account: the pseudonymous username, a passkey, the language and
 * signing out. A system modal with an inline title, its list in the
 * system's inset grouped style. Signed out, it asks to sign in.
 */
export default function CollectionScreen() {
  const auth = useAuth();
  const signedIn = auth.session !== null;
  const collection = useQuery({
    queryKey: ["collection", auth.session?.user.id],
    queryFn: ({ signal }) => getCollection(signal),
    enabled: signedIn,
  });
  const [kind, setKind] = useState<TreeKind | null>(null);
  const trees = useMemo(
    () => (collection.data ? foundTrees(collection.data) : []),
    [collection.data],
  );
  const counts = useMemo(() => {
    const byKind = new Map<TreeKind, number>();
    for (const tree of trees)
      byKind.set(tree.kind, (byKind.get(tree.kind) ?? 0) + 1);
    return byKind;
  }, [trees]);

  // SwiftUI's ContentUnavailableView has no Android side: it crashed the
  // screen there. The same empty state, in React Native and M3's colours.
  if (!signedIn && Platform.OS === "android") {
    return (
      <View style={styles.signedOut}>
        <SymbolView name="leaf" size={48} tintColor={m3.onSurfaceVariant} />
        <Text style={styles.signedOutTitle} accessibilityRole="header">
          {t.collection.title}
        </Text>
        <Text style={styles.signedOutBody}>{t.verify.signInBody}</Text>
        <Pressable
          onPress={() => router.push("/signin")}
          accessibilityRole="button"
          android_ripple={{ color: "rgba(241, 245, 141, 0.16)" }}
          style={styles.signedOutButton}
        >
          <Text style={styles.signedOutButtonText}>{t.nav.signIn}</Text>
        </Pressable>
      </View>
    );
  }

  if (!signedIn) {
    return (
      <Host style={{ flex: 1 }}>
        <ContentUnavailableView
          // Text without a font of its own: TheBasics, not SF.
          modifiers={[font({ textStyle: "body" })]}
          title={t.collection.title}
          systemImage="leaf"
          description={t.verify.signInBody}
          actions={
            <Button
              label={t.nav.signIn}
              onPress={() => router.push("/signin")}
            />
          }
        />
      </Host>
    );
  }

  const shown = kind ? trees.filter((tree) => tree.kind === kind) : trees;

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      {/* Figma 3298 (full flow): how much of the garden is found, and the
          rank's stage in a yellow disc at the other end. */}
      <View style={styles.gardenHeader}>
        <Text style={styles.subtitle}>
          {fill(t.collection.garden.complete, {
            percent: percent.format(
              (KINDS.length - KINDS.filter((k) => !counts.has(k)).length) /
                KINDS.length,
            ),
          })}
        </Text>
        {collection.data ? (
          <View style={styles.level}>
            <View style={styles.levelDisc}>
              <TreeArt kind="broad" height={26} color={colors.onSun} />
            </View>
            <Text style={styles.levelText}>
              {t.progress.ranks[rankFor(collection.data.points).key]}
            </Text>
          </View>
        ) : null}
      </View>

      {collection.isPending ? (
        <ActivityIndicator style={styles.loading} />
      ) : collection.isError ? (
        <View style={styles.message}>
          <Text style={styles.secondary}>{t.collection.failed}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void collection.refetch()}
          >
            <Text style={styles.link}>{t.collection.retry}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Garden trees={trees} counts={counts} />
          <KindTabs
            total={trees.length}
            counts={counts}
            selected={kind}
            onSelect={(next) => {
              void Haptics.selectionAsync();
              setKind(next);
            }}
          />
          {shown.length === 0 ? (
            <Text style={[styles.secondary, styles.message]}>
              {trees.length === 0
                ? t.collection.empty
                : t.collection.garden.toFind}
            </Text>
          ) : (
            // The Figma's rows (Ready for dev 1058:984): each tree its own
            // sky blue card. Content, so no glass on them.
            <View style={styles.cards}>
              {shown.map((tree) => (
                <TreeRow
                  key={tree.key}
                  tree={tree}
                  onDeleted={() => void collection.refetch()}
                />
              ))}
            </View>
          )}
          {collection.data ? (
            <Text style={[styles.footnote, styles.inset]}>
              {plural(
                t.collection.streetsCount,
                collection.data.streets_helped,
              )}
            </Text>
          ) : null}
        </>
      )}

      <Text style={[styles.header, styles.inset]}>
        {t.collection.garden.account}
      </Text>
      <View style={styles.group}>
        <View style={[styles.row, styles.cell]}>
          <SymbolView
            name="person.crop.circle"
            size={22}
            tintColor={colors.tint}
          />
          <Text style={styles.cellLabel}>
            {auth.isTemporary ? t.auth.temporaryAs : t.auth.signedInAs}
          </Text>
          {/* Usernames are English words; shown as they are. */}
          <Text style={styles.username} numberOfLines={1}>
            {auth.profile?.username ?? ""}
          </Text>
        </View>
        {auth.isTemporary ? (
          <ActionRow
            icon="person.badge.key"
            label={t.auth.saveAccount}
            onPress={() =>
              router.push({ pathname: "/signin", params: { mode: "claim" } })
            }
          />
        ) : (
          <ActionRow
            icon="person.badge.key"
            label={t.auth.addPasskey}
            onPress={() => void auth.registerPasskey().catch(() => {})}
          />
        )}
        <ActionRow
          icon="globe"
          label={`${t.language}: ${LANGUAGES[LANG].name}`}
          onPress={() => void Linking.openSettings()}
        />
      </View>
      <View style={styles.group}>
        {/* Signing out of a temporary account would lose it: sign in to
            another from here instead, and it all comes along. */}
        {auth.isTemporary ? (
          <ActionRow
            label={t.nav.signIn}
            first
            onPress={() => router.push("/signin")}
          />
        ) : (
          <ActionRow
            label={t.nav.signOut}
            destructive
            first
            onPress={() => void auth.signOut()}
          />
        )}
      </View>
      {auth.isTemporary ? (
        <Text style={[styles.footnote, styles.inset]}>
          {t.auth.temporaryNote}
        </Text>
      ) : null}
    </ScrollView>
  );
}

/** A tree's height in the garden, varied a little so it looks grown. */
function gardenHeight(index: number) {
  return 140 + ((index * 37) % 5) * 8;
}

/**
 * The garden: a tree for each one found, then the kinds still to find as
 * dashed outlines, standing on the brown ground line. It scrolls sideways,
 * from the start side, as the Figma's does.
 */
function Garden({
  trees,
  counts,
}: {
  trees: Found[];
  counts: Map<TreeKind, number>;
}) {
  const missing = KINDS.filter((kind) => !counts.has(kind));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={plural(t.collection.garden.count, trees.length)}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.garden}
      >
        {trees.map((tree, index) => (
          <GrainyTree
            key={tree.key}
            kind={tree.kind}
            height={gardenHeight(index)}
            grain={0.33}
          />
        ))}
        {missing.map((kind, index) => (
          <TreeArt
            key={kind}
            kind={kind}
            dashed
            height={gardenHeight(trees.length + index)}
            color={colors.secondaryLabel}
          />
        ))}
      </ScrollView>
      <View style={styles.ground} />
    </View>
  );
}

/**
 * A found tree with Ready for dev's grain (Figma 1058:1178) printed on it
 * and nowhere else: the brown and the grain inside the tree's shape. The
 * grain's overlay blend needs the brown under it in the same mask, or iOS
 * blends it with nothing and it shows as plain grey. Fainter at night, as
 * the web's (client/features/collection/TreeArt.module.css).
 */
function GrainyTree({
  kind,
  height,
  grain,
}: {
  kind: TreeKind;
  height: number;
  grain: number;
}) {
  const width = artWidth(`tree-${kind}`, height);
  return (
    <MaskedView
      style={{ width, height }}
      maskElement={<TreeArt kind={kind} height={height} color="#000" />}
    >
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.tint }]}
      />
      <PaperGrain opacity={grain} />
    </MaskedView>
  );
}

/**
 * Tabs for each kind of tree, as the Figma's: "all" with the number of
 * trees, then each kind's drawing with a yellow badge of how many, in the
 * app's tint once found and grey until then. They scroll sideways.
 */
function KindTabs({
  total,
  counts,
  selected,
  onSelect,
}: {
  total: number;
  counts: Map<TreeKind, number>;
  selected: TreeKind | null;
  onSelect: (kind: TreeKind | null) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabs}
      accessibilityRole="tablist"
      accessibilityLabel={t.collection.garden.kindsLabel}
    >
      <Tab
        label={t.collection.garden.all}
        selected={selected === null}
        onPress={() => onSelect(null)}
      >
        <Text style={styles.total}>{count.format(total)}</Text>
      </Tab>
      {KINDS.map((kind) => {
        const n = counts.get(kind) ?? 0;
        return (
          <Tab
            key={kind}
            label={t.collection.kinds[kind]}
            count={n}
            selected={selected === kind}
            onPress={() => onSelect(kind)}
          >
            <TreeArt
              kind={kind}
              height={30}
              color={n > 0 ? colors.tint : colors.tertiaryLabel}
            />
            {n > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{count.format(n)}</Text>
              </View>
            ) : null}
          </Tab>
        );
      })}
    </ScrollView>
  );
}

function Tab({
  label,
  count: n,
  selected,
  onPress,
  children,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={
        n === undefined ? label : `${label}, ${count.format(n)}`
      }
      style={styles.tab}
    >
      <View style={styles.tabIcon}>{children}</View>
      <Text
        style={[styles.tabLabel, n === 0 && styles.tabLabelEmpty]}
        numberOfLines={2}
      >
        {label}
      </Text>
      <View style={[styles.underline, selected && styles.underlineOn]} />
    </Pressable>
  );
}

/**
 * A row as the Figma's (1058:984): the tree's drawing at the start, its
 * name and where and when it was checked, and a chevron at the end. With a
 * photo of the person's own, tapping it offers to delete that photo, as the
 * web's species page does.
 */
function TreeRow({ tree, onDeleted }: { tree: Found; onDeleted: () => void }) {
  const date = shortDate(tree.at);
  const detail = tree.street
    ? fill(t.collection.garden.verified, { date, street: tree.street })
    : fill(t.collection.garden.verifiedNoStreet, { date });
  const words = t.collection.deletePhoto;
  const path = tree.photoPath;
  const rare = tree.rarity
    ? fill(t.collection.garden.rareLabel, {
        why: t.map.tree.rare[tree.rarity],
      })
    : null;

  function remove(photo: string) {
    deletePhoto(photo)
      .then(() => {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
        onDeleted();
        Alert.alert(words.done);
      })
      .catch(() => Alert.alert(words.failed));
  }

  function openActions(photo: string) {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: tree.name,
        options: [words.label, t.contribute.cancel],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      (index) => {
        if (index !== 0) return;
        Alert.alert(words.title, words.body, [
          { text: t.contribute.cancel, style: "cancel" },
          {
            text: words.confirm,
            style: "destructive",
            onPress: () => remove(photo),
          },
        ]);
      },
    );
  }

  return (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        styles.treeRow,
        styles.card,
        pressed && path ? styles.cardPressed : null,
      ]}
      disabled={!path}
      onPress={path ? () => openActions(path) : undefined}
      accessibilityRole={path ? "button" : undefined}
      accessibilityLabel={[tree.name, rare, detail].filter(Boolean).join(", ")}
      accessibilityHint={path ? words.label : undefined}
    >
      <View style={styles.rowIcon}>
        <TreeArt kind={tree.kind} height={45} color={colors.tint} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.name} numberOfLines={1}>
          {tree.name}
        </Text>
        <Text style={styles.detail} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      {rare ? (
        // The map's sparkle, in the sun yellow of the count badges.
        <View style={styles.rare}>
          <SymbolView name="sparkles" size={12} tintColor={colors.onSun} />
          <Text style={styles.rareText}>{t.collection.garden.rare}</Text>
        </View>
      ) : null}
      {path ? (
        <SymbolView
          name="chevron.forward"
          size={16}
          weight="semibold"
          tintColor={colors.tint}
        />
      ) : null}
    </Pressable>
  );
}

function ActionRow({
  icon,
  label,
  destructive = false,
  first = false,
  onPress,
}: {
  icon?: SFSymbol;
  label: string;
  destructive?: boolean;
  first?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        styles.cell,
        !first && styles.separator,
        pressed && styles.pressed,
      ]}
    >
      {icon ? (
        <SymbolView name={icon} size={22} tintColor={colors.tint} />
      ) : null}
      <Text
        style={[
          styles.cellLabel,
          destructive ? styles.destructive : styles.action,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  signedOut: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 32,
    backgroundColor: m3.surface,
  },
  signedOutTitle: { color: m3.onSurface, fontSize: 22, fontWeight: "600" },
  signedOutBody: {
    color: m3.onSurfaceVariant,
    fontSize: 16,
    textAlign: "center",
  },
  signedOutButton: {
    marginTop: 8,
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 999,
    backgroundColor: m3.pane,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  signedOutButtonText: {
    color: m3.onPaneAccent,
    fontSize: 16,
    fontWeight: "600",
  },
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingBottom: 40 },
  inset: { marginHorizontal: 36 },
  // The Figma's "יש לך עד כה 7 עצים": 18/20, in the brown.
  gardenHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    marginTop: 4,
    gap: 12,
  },
  subtitle: {
    flex: 1,
    color: colors.tint,
    fontSize: 18,
    lineHeight: 20,
    textAlign: "left",
    fontWeight: "500",
  },
  level: { alignItems: "center", gap: 3 },
  levelDisc: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.sun,
  },
  levelText: {
    color: colors.tint,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: "500",
  },
  loading: { marginTop: 40 },
  message: { marginHorizontal: 20, marginTop: 24, gap: 8 },
  secondary: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  link: { color: colors.tint, fontSize: 17, fontWeight: "600" },
  garden: {
    alignItems: "flex-end",
    gap: 4,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  ground: { height: 4, backgroundColor: colors.tint },
  tabs: { paddingHorizontal: 12, paddingTop: 14, gap: 4 },
  tab: { width: 70, alignItems: "center", gap: 4 },
  tabIcon: { height: 32, justifyContent: "flex-end", alignItems: "center" },
  total: {
    color: colors.tint,
    fontSize: 26,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -12,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    paddingHorizontal: 4,
    backgroundColor: colors.sun,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.onSun, fontSize: 11, fontWeight: "700" },
  rare: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.sun,
  },
  rareText: { color: colors.onSun, fontSize: 12, fontWeight: "600" },
  tabLabel: {
    color: colors.label,
    fontSize: 11,
    textAlign: "center",
    minHeight: 28,
  },
  tabLabelEmpty: { color: colors.tertiaryLabel },
  underline: { width: 28, height: 2.5, borderRadius: 1.25 },
  underlineOn: { backgroundColor: colors.tint },
  group: {
    marginHorizontal: 16,
    marginTop: 18,
    borderRadius: radii.card,
    borderCurve: "continuous",
    backgroundColor: colors.cell,
    overflow: "hidden",
  },
  // The Figma's rows: 330 wide on its 393 px phone, 10 px corners, 9 apart.
  cards: { marginHorizontal: 32, marginTop: 18, gap: 9 },
  card: {
    borderRadius: 10,
    borderCurve: "continuous",
    backgroundColor: colors.sky,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  cardPressed: { opacity: 0.8 },
  treeRow: { paddingHorizontal: 20, paddingVertical: 8, minHeight: 62 },
  separator: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  rowIcon: { width: 40, alignItems: "center" },
  rowText: { flex: 1, gap: 2 },
  // 18/20 medium over 14, both in the brown, as the Figma's.
  name: {
    color: colors.tint,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: "500",
    textAlign: "left",
  },
  detail: { color: colors.tint, fontSize: 14, textAlign: "left" },
  footnote: {
    color: colors.secondaryLabel,
    fontSize: 13,
    textAlign: "left",
    marginTop: 8,
  },
  header: {
    color: colors.secondaryLabel,
    fontSize: 13,
    textAlign: "left",
    marginTop: 28,
    marginBottom: -10,
  },
  cell: { paddingHorizontal: 16, minHeight: 50 },
  cellLabel: { flex: 1, color: colors.label, fontSize: 17, textAlign: "left" },
  action: { color: colors.tint },
  destructive: { color: colors.danger, textAlign: "center" },
  username: { color: colors.secondaryLabel, fontSize: 17, flexShrink: 1 },
  pressed: { backgroundColor: colors.fill },
});
