import * as Haptics from "expo-haptics";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState, type ReactNode } from "react";
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { mapCredits } from "@client/features/map/credits";
import { MAPLIBRE_LICENSE } from "@/lib/licenses";
import { ADDRESS, ADDRESSES, setAddress, type Address } from "@/lib/address";
import { saveAddress } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { Text } from "@/theme/type";
import { m3, shape } from "@/android/m3";
import type { VoiceSwitch } from "@/navigation/voice";

/*
 * Android's MapControls (the Figma's "Android · M3 Expressive"): the map's
 * buttons are brown with yellow icons. Over home and the routes, a small
 * vertical floating toolbar (the settings menu) above the
 * Material FAB for "my location", all on one 56 dp axis with 12 dp between
 * them and the same elevation, so they read as one column (home's report
 * button, RoundMapButton, tops it). In navigation, where there is no
 * locate button, the toolbar lies flat. The settings menu is a Material
 * menu: the address form (Hebrew and Arabic only) and the map's credits,
 * which are not on the map itself. Nothing here switches what the map
 * shows: it always shows the shade, the parks and the trees.
 */

/** "Apple Weather", as WeatherKit names it, in every language. */
const CREDITS = mapCredits(LANG);

/** A toolbar button, in dp. */
const BUTTON = 48;
/** The toolbar's padding around its buttons. */
const PAD = 4;
/** Material's FAB: the toolbar's width too, so the column lines up. */
const FAB = BUTTON + 2 * PAD;
/** The space between the column's pieces. */
const GAP = 12;
/** Every piece of the column lies at the same height over the map. */
const ELEVATION = 3;

/**
 * How tall the controls stand with "my location" (the settings menu in the
 * toolbar, the gap, the FAB), so home's report button sits above them.
 */
export const MAP_CONTROLS_HEIGHT = BUTTON + 2 * PAD + GAP + FAB;

export function MapControls({
  onLocate,
  onEnd,
  voice,
  style,
}: {
  onLocate?: () => void;
  /** Navigation (Android only): ending the walk, first in the toolbar. */
  onEnd?: () => void;
  /** Navigation: spoken guidance on or off, after ending (Figma 1070:159). */
  voice?: VoiceSwitch;
  style?: ViewStyle;
}) {
  const [menu, setMenu] = useState(false);
  const flat = !onLocate;

  const tools = (
    <View style={[styles.toolbar, flat ? styles.row : styles.column]}>
      {onEnd ? (
        <Pressable
          onPress={onEnd}
          accessibilityRole="button"
          accessibilityLabel={t.actions.finish}
          android_ripple={{ borderless: true, radius: BUTTON / 2 }}
          style={[styles.tool, styles.end]}
        >
          <SymbolView name="xmark" size={24} tintColor={m3.onAction} />
        </Pressable>
      ) : null}
      {voice ? (
        <ToolButton
          icon={voice.on ? "speaker.wave.2.fill" : "speaker.slash.fill"}
          label={
            voice.on
              ? t.screens.navigate.voice.on
              : t.screens.navigate.voice.off
          }
          onPress={() => {
            void Haptics.selectionAsync();
            voice.onToggle();
          }}
        />
      ) : null}
      <ToolButton
        icon="gearshape"
        label={t.nav.settings}
        onPress={() => setMenu(true)}
      />
    </View>
  );

  return (
    <View style={[flat ? null : styles.stack, style]}>
      {tools}
      {onLocate ? (
        <MapFab
          icon="location"
          label={t.map.myLocation}
          onPress={() => {
            void Haptics.selectionAsync();
            onLocate();
          }}
        />
      ) : null}
      <SettingsMenu open={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

function ToolButton({
  icon,
  label,
  onPress,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{
        color: "rgba(241, 245, 141, 0.2)",
        borderless: true,
        radius: BUTTON / 2,
      }}
      style={styles.tool}
    >
      <SymbolView name={icon} size={22} tintColor={m3.onPaneAccent} />
    </Pressable>
  );
}

function SettingsMenu({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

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

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.scrim} onPress={onClose} accessible={false} />
      <View
        style={[styles.menu, { bottom: insets.bottom + 24 }]}
        accessibilityViewIsModal
      >
        <ScrollView contentContainerStyle={styles.menuContent}>
          {/* Hebrew and Arabic only: English has no such forms. */}
          {LANG === "en" ? null : (
            <MenuSection title={t.address.label}>
              {ADDRESSES.map((address) => (
                <MenuItem
                  key={address}
                  label={t.address[address]}
                  checked={address === ADDRESS}
                  onPress={() => void chooseAddress(address)}
                />
              ))}
            </MenuSection>
          )}
          <MenuSection title={t.map.attribution}>
            {CREDITS.map((credit) => (
              <MenuLink
                key={credit.url}
                label={credit.name}
                onPress={() =>
                  credit.license
                    ? Alert.alert(credit.name, MAPLIBRE_LICENSE)
                    : void Linking.openURL(credit.url)
                }
              />
            ))}
            {/* Apple's terms: word that its weather data was changed. */}
            <Text style={styles.notice}>{t.map.weatherModified}</Text>
          </MenuSection>
        </ScrollView>
      </View>
    </Modal>
  );
}

function MenuSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function MenuItem({
  label,
  checked,
  onPress,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked }}
      android_ripple={{ color: "rgba(88, 69, 55, 0.12)" }}
      style={styles.item}
    >
      <Text style={styles.itemText}>{label}</Text>
      {checked ? (
        <SymbolView name="checkmark" size={20} tintColor={m3.onSurface} />
      ) : null}
    </Pressable>
  );
}

/** A link in the menu: opens in the browser. */
function MenuLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      android_ripple={{ color: "rgba(88, 69, 55, 0.12)" }}
      style={styles.item}
    >
      <Text style={styles.itemText}>{label}</Text>
    </Pressable>
  );
}

/**
 * The Figma's map FAB: Material's 56 dp FAB, a brown rounded square with a
 * yellow icon.
 */
function MapFab({
  icon,
  label,
  onPress,
  onLongPress,
  style,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: "rgba(241, 245, 141, 0.2)" }}
      style={[styles.fab, style]}
    >
      <SymbolView name={icon} size={24} tintColor={m3.onPaneAccent} />
    </Pressable>
  );
}

/**
 * A brown button over the map, with a yellow icon: on Android the same FAB
 * as "my location", so home's report button and the controls below it make
 * one column. Its size is the FAB's, whatever the caller asks for.
 */
export function RoundMapButton({
  icon,
  label,
  onPress,
  onLongPress,
  size,
  style,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  size?: number;
  style?: ViewStyle;
}) {
  void size;
  return (
    <MapFab
      icon={icon}
      label={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={style}
    />
  );
}

const styles = StyleSheet.create({
  stack: { alignItems: "center", gap: GAP },
  toolbar: {
    backgroundColor: m3.pane,
    borderRadius: shape.full,
    padding: PAD,
    elevation: ELEVATION,
  },
  column: { flexDirection: "column" },
  row: { flexDirection: "row", alignItems: "center", gap: 4, padding: 6 },
  tool: {
    width: BUTTON,
    height: BUTTON,
    alignItems: "center",
    justifyContent: "center",
  },
  end: { backgroundColor: m3.action, borderRadius: BUTTON / 2 },
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: shape.fab,
    backgroundColor: m3.pane,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    elevation: ELEVATION,
  },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: m3.scrim },
  menu: {
    position: "absolute",
    start: 16,
    end: 16,
    maxHeight: "70%",
    backgroundColor: m3.surface,
    borderRadius: shape.sheet,
    elevation: 6,
    overflow: "hidden",
  },
  menuContent: { paddingVertical: 12 },
  section: { paddingVertical: 4 },
  notice: {
    color: m3.onSurfaceVariant,
    fontSize: 12,
    paddingHorizontal: 24,
    paddingVertical: 8,
    textAlign: "left",
  },
  sectionTitle: {
    color: m3.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "600",
    paddingHorizontal: 24,
    paddingVertical: 8,
    textAlign: "left",
  },
  item: {
    minHeight: 48,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  itemText: { color: m3.onSurface, fontSize: 16, textAlign: "left" },
});
