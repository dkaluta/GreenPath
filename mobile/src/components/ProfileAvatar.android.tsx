import type { Rank } from "@client/features/collection/progress";
import { CircularWavyProgressIndicator, Host } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import { SymbolView } from "expo-symbols";
import { Image, StyleSheet, View } from "react-native";
import { ART } from "@/art/images";
import { Text } from "@/theme/type";
import { LANG } from "@/lib/i18n";
import { m3 } from "@/android/m3";
import { ExpressiveShape } from "@/android/ExpressiveShape";

/*
 * Android's ProfileAvatar (Figma "Android · M3 Expressive", home): the
 * rank's stage of growth (Figma 1289:442) in a nine-sided cookie, in a wavy progress ring towards the
 * next rank, with how far along on a yellow badge. Signed out, a plain
 * person in the cookie.
 */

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
        {rank ? (
          <Image
            source={ART[`rank-${rank.key}`]}
            tintColor={m3.onLight}
            style={{
              width: Math.round(inner * 0.62),
              height: Math.round(inner * 0.62),
            }}
            resizeMode="contain"
          />
        ) : (
          <SymbolView
            name="person.fill"
            size={Math.round(inner * 0.5)}
            tintColor={m3.onLight}
          />
        )}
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
