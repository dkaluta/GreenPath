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
import type { MapFilter, MapFilters } from "@client/features/map/defaults";
import { setMap3D, useMap3D } from "@client/features/map/view3d";
import { ADDRESS, ADDRESSES, setAddress, type Address } from "@/lib/address";
import { saveAddress } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { readTheme, setTheme, type ThemeSetting } from "@/lib/theme";
import { Text } from "@/theme/type";
import { m3, shape } from "@/android/m3";
import { ExpressiveShape } from "@/android/ExpressiveShape";

/*
 * Android's MapControls (the Figma's "Android · M3 Expressive"): the map's
 * buttons are brown with yellow icons. Over home and the routes, a small
 * vertical floating toolbar (the map menu, 2D/3D, the credits) above a
 * four-sided cookie FAB for "my location"; in navigation, where there is
 * no locate button, the toolbar lies flat. The map menu is a Material
 * menu: what to show, light or dark, and the address form.
 */

const CREDITS = "OpenFreeMap\n© OpenMapTiles\n© OpenStreetMap contributors";

export function showMapCredits() {
  Alert.alert(t.map.attribution, CREDITS, [
    { text: t.map.sheetClose, style: "cancel" },
    {
      text: "OpenStreetMap",
      onPress: () =>
        void Linking.openURL("https://www.openstreetmap.org/copyright"),
    },
  ]);
}

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: "system", label: t.theme.system },
  { value: "light", label: t.theme.light },
  { value: "dark", label: t.theme.dark },
];

const FILTERS: MapFilter[] = [
  "shadows",
  "trees",
  "parks",
  "fountains",
  "benches",
];

/** A toolbar button, in dp. */
const BUTTON = 48;
/** The locate FAB: Material's FAB size. */
const FAB = 56;

export function MapControls({
  onLocate,
  credits = false,
  filters,
  onToggleFilter,
  onEnd,
  style,
}: {
  onLocate?: () => void;
  /** Navigation (Android only): ending the walk, first in the toolbar. */
  onEnd?: () => void;
  filters?: MapFilters;
  onToggleFilter?: (filter: MapFilter) => void;
  credits?: boolean;
  style?: ViewStyle;
}) {
  const [menu, setMenu] = useState(false);
  const solid = useMap3D();
  const to = solid ? t.map.to2d : t.map.to3d;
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
      <ToolButton
        icon="map.fill"
        label={filters ? t.map.layers : t.theme.label}
        onPress={() => setMenu(true)}
      />
      <ToolButton
        text={to.text}
        label={to.label}
        onPress={() => {
          void Haptics.selectionAsync();
          setMap3D(!solid);
        }}
      />
      {credits ? (
        <ToolButton
          icon="info.circle"
          label={t.map.attribution}
          onPress={showMapCredits}
        />
      ) : null}
    </View>
  );

  return (
    <View style={[flat ? null : styles.stack, style]}>
      {tools}
      {onLocate ? (
        <ExpressiveShape
          shape="Cookie4Sided"
          size={FAB}
          color={m3.pane}
          accessibilityLabel={t.map.myLocation}
          onPress={() => {
            void Haptics.selectionAsync();
            onLocate();
          }}
          style={styles.fab}
        >
          <SymbolView name="location" size={24} tintColor={m3.onPaneAccent} />
        </ExpressiveShape>
      ) : null}
      <MapMenu
        open={menu}
        onClose={() => setMenu(false)}
        filters={filters}
        onToggleFilter={onToggleFilter}
      />
    </View>
  );
}

function ToolButton({
  icon,
  text,
  label,
  onPress,
}: {
  icon?: SFSymbol;
  text?: string;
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
      {icon ? (
        <SymbolView name={icon} size={22} tintColor={m3.onPaneAccent} />
      ) : (
        <Text style={styles.toolText}>{text}</Text>
      )}
    </Pressable>
  );
}

function MapMenu({
  open,
  onClose,
  filters,
  onToggleFilter,
}: {
  open: boolean;
  onClose: () => void;
  filters?: MapFilters;
  onToggleFilter?: (filter: MapFilter) => void;
}) {
  const insets = useSafeAreaInsets();
  const [theme, setThemeState] = useState(readTheme);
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
          {filters && onToggleFilter ? (
            <MenuSection title={t.map.filtersLabel}>
              {FILTERS.map((filter) => (
                <MenuItem
                  key={filter}
                  label={t.map.filters[filter]}
                  checked={filters[filter]}
                  role="checkbox"
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onToggleFilter(filter);
                  }}
                />
              ))}
            </MenuSection>
          ) : null}
          <MenuSection title={t.theme.label}>
            {THEMES.map((option) => (
              <MenuItem
                key={option.value}
                label={option.label}
                checked={option.value === theme}
                role="radio"
                onPress={() => {
                  void Haptics.selectionAsync();
                  setTheme(option.value);
                  setThemeState(option.value);
                }}
              />
            ))}
          </MenuSection>
          {LANG === "en" ? null : (
            <MenuSection title={t.address.label}>
              {ADDRESSES.map((address) => (
                <MenuItem
                  key={address}
                  label={t.address[address]}
                  checked={address === ADDRESS}
                  role="radio"
                  onPress={() => void chooseAddress(address)}
                />
              ))}
            </MenuSection>
          )}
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
  role,
  onPress,
}: {
  label: string;
  checked: boolean;
  role: "checkbox" | "radio";
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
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

/** A round brown button over the map, with a yellow icon. */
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
  onLongPress?: () => void;
  size?: number;
  style?: ViewStyle;
}) {
  return (
    <ExpressiveShape
      shape="Cookie6Sided"
      size={size}
      color={m3.pane}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={style}
    >
      <SymbolView name={icon} size={size * 0.44} tintColor={m3.onPaneAccent} />
    </ExpressiveShape>
  );
}

const styles = StyleSheet.create({
  stack: { alignItems: "center", gap: 12 },
  toolbar: {
    backgroundColor: m3.pane,
    borderRadius: shape.full,
    padding: 4,
    elevation: 3,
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
  toolText: { color: m3.onPaneAccent, fontSize: 16, fontWeight: "600" },
  fab: { elevation: 3 },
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
