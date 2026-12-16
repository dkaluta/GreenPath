import type { Rank, RankKey } from "@client/features/collection/progress";
import { CircularWavyProgressIndicator, Host } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { StyleSheet, View } from "react-native";
import { Text } from "@/theme/type";
import { LANG } from "@/lib/i18n";
import { m3 } from "@/android/m3";
import { ExpressiveShape } from "@/android/ExpressiveShape";

/*
 * Android's ProfileAvatar (Figma "Android · M3 Expressive", home): the
 * rank's icon in a nine-sided cookie, in a wavy progress ring towards the
 * next rank, with how far along on a yellow badge. Signed out, a plain
 * person in the cookie.
 */

const ICONS: Record<RankKey, SFSymbol> = {
  sprout: "leaf",
  sapling: "camera.macro",
  young: "tree",
  veteran: "tree.fill",
};

const percent = new Intl.NumberFormat(LANG, {
  style: "percent",
  maximumFractionDigits: 0,
});

export function ProfileAvatar({
  rank,
  size,
}: {
  rank: Rank | null;
  size: number;
}) {
  const inner = Math.round(size * 0.74);
  return (
    <View style={{ width: size, height: size }}>
      {rank ? (
        <Host style={StyleSheet.absoluteFill} pointerEvents="none">
          <CircularWavyProgressIndicator
            progress={rank.progress}
            color={m3.leaf}
            trackColor={m3.outlineVariant}
            modifiers={[fillMaxSize()]}
          />
        </Host>
      ) : null}
      <ExpressiveShape
        shape="Cookie9Sided"
        size={inner}
        color={m3.avatar}
        style={styles.center}
      >
        <SymbolView
          name={rank ? ICONS[rank.key] : "person.fill"}
          size={Math.round(inner * 0.5)}
          tintColor={m3.onLight}
        />
      </ExpressiveShape>
      {rank ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{percent.format(rank.progress)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: "absolute", top: "13%", start: "13%" },
  badge: {
    position: "absolute",
    bottom: -2,
    end: -6,
    backgroundColor: m3.sun,
    borderRadius: 999,
    paddingHorizontal: 4,
  },
  badgeText: { color: m3.onSun, fontSize: 9, fontWeight: "700" },
});
