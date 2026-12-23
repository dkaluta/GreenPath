import {
  Button,
  Divider,
  Host,
  Image,
  Menu,
  Section,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  foregroundStyle,
  frame,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import * as Haptics from "expo-haptics";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import type { MapFilter, MapFilters } from "@client/features/map/defaults";
import { setMap3D, useMap3D } from "@client/features/map/view3d";
import { ADDRESS, ADDRESSES, setAddress, type Address } from "@/lib/address";
import { saveAddress } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { readTheme, setTheme, type ThemeSetting } from "@/lib/theme";
import { colors, glassPalette } from "@/theme/colors";
import type { VoiceSwitch } from "@/navigation/voice";
import { BrandGlass } from "./Brand";

/*
 * The map's own buttons, as Apple Maps has them: one glass capsule with
 * the map's look (here: system, light or dark, the web menu's choice) over
 * 2D/3D (the letters of the view it switches to, as Apple Maps writes
 * them) and "my location", at the end side of the screen (mirrored in Hebrew and
 * Arabic, as Apple Maps is). Screens without the search sheet add the map
 * credits that the OpenStreetMap and OpenMapTiles licences require
 * (MapLibre's own floating "i" is switched off in MapView).
 */

/** The credits for the map tiles and data. Names, so not translated. */
const CREDITS = "OpenFreeMap\n© OpenMapTiles\n© OpenStreetMap contributors";

/** The greeting's weather (lib/weather.ts): Apple asks for its mark and a link to its sources. */
const WEATHER_CREDIT = "\uF8FF Weather";
const WEATHER_SOURCES = "https://weatherkit.apple.com/legal-attribution.html";

export function showMapCredits() {
  Alert.alert(t.map.attribution, `${CREDITS}\n${WEATHER_CREDIT}`, [
    {
      text: "OpenStreetMap",
      onPress: () =>
        void Linking.openURL("https://www.openstreetmap.org/copyright"),
    },
    {
      text: WEATHER_CREDIT,
      onPress: () => void Linking.openURL(WEATHER_SOURCES),
    },
    { text: t.map.sheetClose, style: "cancel" },
  ]);
}

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: "system", label: t.theme.system },
  { value: "light", label: t.theme.light },
  { value: "dark", label: t.theme.dark },
];

/** What the map menu can show and hide; the web's filter chips. */
const FILTERS: MapFilter[] = [
  "shadows",
  "trees",
  "parks",
  "fountains",
  "benches",
];

/** One button's slot in the capsule, in points. */
const SLOT = { width: 52, height: 48 };

/**
 * How tall the controls stand with "my location" (map menu, 2D/3D, my
 * location, and the capsule's padding), so a button can sit above them.
 */
export const MAP_CONTROLS_HEIGHT = 3 * 48 + 8;

export function MapControls({
  onLocate,
  credits = false,
  filters,
  onToggleFilter,
  voice,
  style,
}: {
  onLocate?: () => void;
  /** Navigation: turning the spoken guidance on or off. */
  voice?: VoiceSwitch;
  /** With onToggleFilter: "What to show on the map" in the map menu. */
  filters?: MapFilters;
  onToggleFilter?: (filter: MapFilter) => void;
  /** Put the credits in the capsule, for screens without the search sheet. */
  credits?: boolean;
  style?: ViewStyle;
}) {
  const [theme, setThemeState] = useState(readTheme);
  const { session } = useAuth();

  // Saved with the profile first, as on the web: the app then restarts in
  // the new form.
  async function chooseAddress(address: Address) {
    if (address === ADDRESS) return;
    void Haptics.selectionAsync();
    if (session) {
      await saveAddress(address).catch((error: unknown) =>
        console.error("Could not save the address:", error),
      );
    }
    setAddress(address);
  }
  const brand = glassPalette;
  const slot = frame(SLOT);
  const solid = useMap3D();
  const to = solid ? t.map.to2d : t.map.to3d;
  const rows = 2 + (voice ? 1 : 0) + (onLocate ? 1 : 0) + (credits ? 1 : 0);
  const height = rows * SLOT.height;

  return (
    <BrandGlass
      isInteractive
      style={[styles.capsule, { height: height + 8 }, style]}
    >
      {/* One SwiftUI column, so every button sits in the same slot. */}
      {/* No safe area: riding on a full-height sheet, the capsule passes
          under the status bar, and SwiftUI would push its icons down. */}
      <Host ignoreSafeArea="all" style={{ width: SLOT.width, height }}>
        <VStack spacing={0}>
          <Menu
            label={
              <Image
                systemName="map.fill"
                size={20}
                color="primary"
                modifiers={[slot]}
              />
            }
            modifiers={[
              accessibilityLabel(filters ? t.map.layers : t.theme.label),
            ]}
          >
            {filters && onToggleFilter ? (
              <Section title={t.map.filtersLabel}>
                {FILTERS.map((filter) => (
                  <Button
                    key={filter}
                    label={t.map.filters[filter]}
                    systemImage={filters[filter] ? "checkmark" : undefined}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      onToggleFilter(filter);
                    }}
                  />
                ))}
              </Section>
            ) : null}
            <Section title={t.theme.label}>
              {THEMES.map((option) => (
                <Button
                  key={option.value}
                  label={option.label}
                  systemImage={option.value === theme ? "checkmark" : undefined}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setTheme(option.value);
                    setThemeState(option.value);
                  }}
                />
              ))}
            </Section>
            {/* Hebrew and Arabic only: English has no such forms. */}
            {LANG === "en" ? null : (
              <Section title={t.address.label}>
                {ADDRESSES.map((address) => (
                  <Button
                    key={address}
                    label={t.address[address]}
                    systemImage={address === ADDRESS ? "checkmark" : undefined}
                    onPress={() => void chooseAddress(address)}
                  />
                ))}
              </Section>
            )}
          </Menu>
          <Divider modifiers={[padding({ horizontal: 12 })]} />
          <Button
            onPress={() => {
              void Haptics.selectionAsync();
              setMap3D(!solid);
            }}
            modifiers={[buttonStyle("plain"), accessibilityLabel(to.label)]}
          >
            <Text
              modifiers={[
                font({ size: 17, weight: "semibold" }),
                foregroundStyle({ type: "hierarchical", style: "primary" }),
                slot,
              ]}
            >
              {to.text}
            </Text>
          </Button>
          {voice ? <Divider modifiers={[padding({ horizontal: 12 })]} /> : null}
          {voice ? (
            <Button
              onPress={() => {
                void Haptics.selectionAsync();
                voice.onToggle();
              }}
              modifiers={[
                buttonStyle("plain"),
                accessibilityLabel(
                  voice.on
                    ? t.screens.navigate.voice.on
                    : t.screens.navigate.voice.off,
                ),
              ]}
            >
              <Image
                systemName={
                  voice.on ? "speaker.wave.2.fill" : "speaker.slash.fill"
                }
                size={20}
                color={voice.on ? brand.tint : "secondary"}
                modifiers={[slot]}
              />
            </Button>
          ) : null}
          {onLocate ? (
            <Divider modifiers={[padding({ horizontal: 12 })]} />
          ) : null}
          {onLocate ? (
            <Button
              onPress={() => {
                void Haptics.selectionAsync();
                onLocate();
              }}
              modifiers={[
                buttonStyle("plain"),
                accessibilityLabel(t.map.myLocation),
              ]}
            >
              <Image
                systemName="location"
                size={20}
                color={brand.tint}
                modifiers={[slot]}
              />
            </Button>
          ) : null}
          {credits ? (
            <Divider modifiers={[padding({ horizontal: 12 })]} />
          ) : null}
          {credits ? (
            <Button
              onPress={showMapCredits}
              modifiers={[
                buttonStyle("plain"),
                accessibilityLabel(t.map.attribution),
              ]}
            >
              <Image
                systemName="info.circle"
                size={20}
                color="primary"
                modifiers={[slot]}
              />
            </Button>
          ) : null}
        </VStack>
      </Host>
    </BrandGlass>
  );
}

/** A round glass button over the map. */
export function RoundMapButton({
  icon,
  label,
  onPress,
  onLongPress,
  size = 48,
  style,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
  /** Holding it; for hidden gestures, so it has no label of its own. */
  onLongPress?: () => void;
  size?: number;
  style?: ViewStyle;
}) {
  return (
    <BrandGlass
      isInteractive
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={1200}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.fill}
        hitSlop={4}
      >
        <SymbolView
          name={icon}
          size={size * 0.44}
          tintColor={colors.label}
          weight="medium"
        />
      </Pressable>
    </BrandGlass>
  );
}

const styles = StyleSheet.create({
  capsule: {
    width: SLOT.width,
    borderRadius: SLOT.width / 2,
    overflow: "hidden",
    paddingVertical: 4,
  },
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
});
