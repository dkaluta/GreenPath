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
  frame,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import * as Haptics from "expo-haptics";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { Linking, Pressable, StyleSheet, type ViewStyle } from "react-native";
import { mapCredits } from "@client/features/map/credits";
import { ADDRESS, ADDRESSES, setAddress, type Address } from "@/lib/address";
import { saveAddress } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { colors, glassPalette } from "@/theme/colors";
import type { VoiceSwitch } from "@/navigation/voice";
import { BrandGlass } from "./Brand";

/*
 * The map's own buttons, as Apple Maps has them: one glass capsule with
 * the settings menu (the address form in Hebrew and Arabic, and the map's
 * credits that the OpenStreetMap and OpenMapTiles licences require) over
 * "my location", at the end side of the screen (mirrored in Hebrew and
 * Arabic, as Apple Maps is). No credit on the map itself (MapLibre's own
 * "i" is switched off in MapView). Nothing here switches what the map
 * shows: it always shows the shade, the parks and the trees.
 */

/**
 * A menu item can show only words, so the weather is credited as Apple's
 * mark reads: its logo, which the iPhone's fonts draw, and the name in the
 * app's language (" מזג אוויר", " الطقس").
 */
const CREDITS = mapCredits(LANG, { appleLogo: true });

/** One button's slot in the capsule, in points. */
const SLOT = { width: 52, height: 48 };

/**
 * How tall the controls stand with "my location" (the settings menu, my
 * location, and the capsule's padding), so a button can sit above them.
 */
export const MAP_CONTROLS_HEIGHT = 2 * SLOT.height + 8;

export function MapControls({
  onLocate,
  voice,
  style,
}: {
  onLocate?: () => void;
  /** Navigation: turning the spoken guidance on or off. */
  voice?: VoiceSwitch;
  style?: ViewStyle;
}) {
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
  const rows = 1 + (voice ? 1 : 0) + (onLocate ? 1 : 0);
  // A line between each button and the one above it.
  const divider = <Divider modifiers={[padding({ horizontal: 12 })]} />;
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
                systemName="gearshape"
                size={20}
                color="primary"
                modifiers={[slot]}
              />
            }
            modifiers={[accessibilityLabel(t.nav.settings)]}
          >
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
            <Section title={t.map.attribution}>
              {CREDITS.map((credit) => (
                <Button
                  key={credit.url}
                  label={credit.name}
                  onPress={() => void Linking.openURL(credit.url)}
                />
              ))}
              {/* Apple's terms: word that its weather data was changed. */}
              <Text>{t.map.weatherModified}</Text>
            </Section>
          </Menu>
          {voice ? divider : null}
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
          {onLocate ? divider : null}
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
