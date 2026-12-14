import {
  cityName,
  placeName,
  type Place,
} from "@client/features/places/search";
import type { Rank } from "@client/features/collection/progress";
import type { LatLng } from "@shared/schemas/route";
import type { PresentationDetent } from "@expo/ui/swift-ui/modifiers";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/theme/type";
import { LANG, t } from "@/lib/i18n";
import { useWeatherNow } from "@/lib/weather";
import { greetingFor, greetingLineFor } from "@client/lib/i18n/greetings";
import { m3, shape } from "@/android/m3";
import { MapSheet } from "@/android/MapSheet";
import { showMapCredits } from "./MapControls";
import { ProfileAvatar } from "./ProfileAvatar";

/*
 * Android's HomeSheet (Figma "Android · M3 Expressive", home 1066:9): a
 * brown standard bottom sheet with a drag handle, the greeting in yellow,
 * and the light search bar with the person's avatar at its end. Pulled up,
 * the recent destinations and the map's credits.
 */

/** The sheet's lowest height, in dp, above the gesture bar. */
export const HOME_SHEET_LOW = 232;

const SEARCH_ROW = 56;

export type HomeExit =
  | { to: "search" }
  | { to: "collection" }
  | { to: "walk" }
  | { to: "contribute" }
  | { to: "place"; place: Place }
  | { to: "point"; point: LatLng; name: string };

export function HomeSheet({
  presented,
  rank,
  username,
  point,
  recents,
  onLeave,
  onDismiss,
  onDetentChange,
  onTopChange,
}: {
  presented: boolean;
  rank: Rank | null;
  username: string | null;
  /** Where the phone is, exactly or roughly, for the greeting's weather. */
  point: LatLng | null;
  recents: Place[];
  onLeave: (exit: HomeExit) => void;
  onDismiss: () => void;
  onDetentChange?: (detent: PresentationDetent) => void;
  onTopChange?: (y: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const detents = [
    HOME_SHEET_LOW + insets.bottom,
    Math.round(height * 0.5),
    Math.round(height * 0.9),
  ];
  const [index, setIndex] = useState(0);
  // How it is outside, from our server on Android; null until known.
  const weather = useWeatherNow(point);
  const mood = weather?.mood ?? null;
  const low = index === 0;

  return (
    <MapSheet
      detents={detents}
      index={index}
      onIndexChange={(next) => {
        setIndex(next);
        onDetentChange?.({ height: detents[next] });
      }}
      presented={presented}
      onDismiss={onDismiss}
      onTopChange={onTopChange}
      color={m3.pane}
      handleColor="rgba(245, 245, 245, 0.4)"
    >
      <ScrollView
        scrollEnabled={!low}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.greeting}>
          <Text
            style={styles.title}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {greetingFor(t.home, username, mood)}
          </Text>
          <Text style={styles.subtitle}>
            {greetingLineFor(t.home, weather, undefined, point)}
          </Text>
        </View>

        {/* The light search bar: brown words, "לאן?" faded. */}
        <View style={styles.search}>
          <Pressable
            onPress={() => onLeave({ to: "search" })}
            accessibilityRole="search"
            accessibilityLabel={t.home.searchLabel}
            android_ripple={{ color: "rgba(88, 69, 55, 0.12)" }}
            style={styles.searchPress}
          >
            <SymbolView
              name="magnifyingglass"
              size={24}
              tintColor={m3.onLight}
            />
            <Text style={styles.placeholder}>{t.home.searchPlaceholder}</Text>
          </Pressable>
          <Pressable
            onPress={() => onLeave({ to: "collection" })}
            accessibilityRole="button"
            accessibilityLabel={t.nav.collection}
            style={styles.avatar}
            hitSlop={6}
          >
            <ProfileAvatar rank={rank} size={44} />
          </Pressable>
        </View>

        {low ? null : (
          <>
            <Text style={styles.section} accessibilityRole="header">
              {t.home.recents}
            </Text>
            {recents.length === 0 ? (
              <Text style={styles.muted}>{t.home.recentsEmpty}</Text>
            ) : (
              <View style={styles.list}>
                {recents.map((place) => (
                  <Pressable
                    key={place.id}
                    onPress={() => onLeave({ to: "place", place })}
                    accessibilityRole="button"
                    android_ripple={{ color: "rgba(245, 245, 245, 0.12)" }}
                    style={styles.row}
                  >
                    <SymbolView
                      name="mappin.circle.fill"
                      size={28}
                      tintColor={m3.onPaneAccent}
                    />
                    <View style={styles.rowText}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {placeName(place, LANG)}
                      </Text>
                      <Text style={styles.muted}>
                        {cityName(place.city, LANG)}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
            <Pressable
              onPress={showMapCredits}
              accessibilityRole="button"
              style={styles.credits}
            >
              <Text style={styles.creditsText}>
                {"© OpenStreetMap · OpenMapTiles · OpenFreeMap"}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </MapSheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingTop: 8, gap: 20 },
  greeting: { gap: 6 },
  // Headline large, emphasized: 32/40.
  title: {
    color: m3.onPaneAccent,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "500",
    textAlign: "left",
  },
  // Body large: 16/24.
  subtitle: {
    color: m3.onPaneAccent,
    fontSize: 16,
    lineHeight: 24,
    textAlign: "left",
  },
  search: {
    height: SEARCH_ROW,
    borderRadius: shape.full,
    backgroundColor: m3.light,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  searchPress: {
    flex: 1,
    height: SEARCH_ROW,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
  },
  placeholder: { color: m3.onLightMuted, fontSize: 16 },
  avatar: { marginEnd: 8 },
  section: {
    color: m3.onPaneAccent,
    fontSize: 22,
    fontWeight: "500",
    textAlign: "left",
  },
  list: { gap: 4, borderRadius: shape.card, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: m3.paneRaised,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: {
    color: m3.onPane,
    fontSize: 16,
    fontWeight: "500",
    textAlign: "left",
  },
  muted: { color: m3.onPaneMuted, fontSize: 14, textAlign: "left" },
  credits: { alignItems: "center", paddingVertical: 8 },
  creditsText: { color: m3.onPaneMuted, fontSize: 12 },
});
