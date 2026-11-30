import { NativeTabs } from "expo-router/native-tabs";
import { useColorScheme } from "react-native";
import { t } from "@/lib/i18n";
import { brand } from "@/theme/colors";

/**
 * The tab bar: the map, and search as the system search tab (on iOS 26 it
 * sits apart at the end of the bar and opens the search field).
 */
export default function TabsLayout() {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return (
    <NativeTabs tintColor={brand[scheme].tint}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t.nav.map}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "map", selected: "map.fill" }}
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="collection">
        <NativeTabs.Trigger.Label>{t.nav.collection}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "leaf", selected: "leaf.fill" }}
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search" role="search">
        <NativeTabs.Trigger.Label>{t.home.search}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
