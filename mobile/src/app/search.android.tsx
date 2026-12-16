import { CITIES } from "@shared/cities";
import { useServerSearch } from "@client/features/places/serverPlaces";
import { usePlaceSearch } from "@client/features/places/usePlaceSearch";
import {
  placeDetail,
  placeName,
  type Place,
} from "@client/features/places/search";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/theme/type";
import { LANG, t } from "@/lib/i18n";
import { getPlaces } from "@/lib/api";
import { pointParam } from "@/lib/params";
import { useRecents } from "@/lib/recents";
import { useLocation } from "@/map/location";
import { m3, shape } from "@/android/m3";

/**
 * Destination search on Android: an M3 search view, full screen, with the
 * light field at the top and the results below. The places and matching
 * are the web's (client/features/places/), as on iOS.
 */
export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const location = useLocation();
  const near =
    location.status === "found" || location.status === "approximate"
      ? location.point
      : null;
  const { ready, results } = usePlaceSearch(
    query,
    near,
    useServerSearch(query, near, getPlaces),
  );
  const { recents, add } = useRecents();
  const typing = query.trim() !== "";
  const shown = typing ? results : recents;

  const choose = (place: Place) => {
    void Haptics.selectionAsync();
    add(place);
    router.dismiss();
    router.push({
      pathname: "/route",
      params: { to: pointParam(place), name: placeName(place, LANG) },
    });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.field}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t.nav.back}
          android_ripple={{ borderless: true, radius: 22 }}
          style={styles.icon}
        >
          <SymbolView
            name="chevron.backward"
            size={24}
            tintColor={m3.onLight}
          />
        </Pressable>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t.home.searchPlaceholder}
          placeholderTextColor={m3.onLightMuted}
          accessibilityLabel={t.home.searchLabel}
          autoFocus
          returnKeyType="search"
          style={styles.input}
        />
        {typing ? (
          <Pressable
            onPress={() => setQuery("")}
            accessibilityRole="button"
            accessibilityLabel={t.map.sheetClose}
            android_ripple={{ borderless: true, radius: 22 }}
            style={styles.icon}
          >
            <SymbolView name="xmark" size={22} tintColor={m3.onLight} />
          </Pressable>
        ) : (
          <View style={styles.icon}>
            <SymbolView
              name="magnifyingglass"
              size={22}
              tintColor={m3.onLight}
            />
          </View>
        )}
      </View>

      {typing && ready && results.length === 0 ? (
        <Empty
          title={t.home.noResults}
          detail={CITIES.filter((c) => c.bundled)
            .map((c) => c.name[LANG])
            .join(" · ")}
        />
      ) : shown.length === 0 ? (
        <Empty
          title={t.home.searchPlaceholder}
          detail={t.home.destinationHint}
        />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(place) => place.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
          ListHeaderComponent={
            <Text style={styles.section} accessibilityRole="header">
              {typing ? t.home.results : t.home.recents}
            </Text>
          }
          renderItem={({ item: place }) => (
            <Pressable
              onPress={() => choose(place)}
              accessibilityRole="button"
              android_ripple={{ color: "rgba(88, 69, 55, 0.12)" }}
              style={styles.row}
            >
              <SymbolView
                name="mappin.circle.fill"
                size={28}
                tintColor={m3.onSurface}
              />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {placeName(place, LANG)}
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {placeDetail(place, LANG, t.places.kinds)}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.empty}>
      <SymbolView
        name="figure.walk"
        size={40}
        tintColor={m3.onSurfaceVariant}
      />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={[styles.muted, styles.centered]}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: m3.surface },
  field: {
    marginHorizontal: 16,
    height: 56,
    borderRadius: shape.sheet,
    backgroundColor: m3.avatar,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    elevation: 2,
  },
  icon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    color: m3.onLight,
    fontSize: 16,
    textAlign: "left",
  },
  section: {
    color: m3.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "600",
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 8,
    textAlign: "left",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: m3.onSurface, fontSize: 16, textAlign: "left" },
  muted: { color: m3.onSurfaceVariant, fontSize: 14, textAlign: "left" },
  centered: { textAlign: "center" },
  empty: { alignItems: "center", gap: 12, padding: 32, marginTop: 40 },
  emptyTitle: {
    color: m3.onSurface,
    fontSize: 18,
    fontWeight: "500",
    textAlign: "center",
  },
});
