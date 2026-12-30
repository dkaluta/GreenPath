import type { ReportKind } from "@shared/schemas/report";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { createReport } from "@/lib/api";
import { ensureAccount } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { paneColors } from "@/theme/colors";
import { Text } from "@/theme/type";

/** The web card's order (client/pages/navigate/ReportPage.tsx). */
const KINDS: ReportKind[] = ["missing_from_map", "no_shade", "damaged"];

/**
 * "עדכון חדש" on the walk, the Figma's brown card (1762:28579) as the
 * system's sheet: a new tree, missing shade, or a damaged tree. "המשך" goes
 * on to photograph a new tree, as the round button by the title does; the
 * other two are sent at once from where the person stood when they opened it
 * (`lat`, `lng`).
 */
export default function ReportScreen() {
  const { lat, lng } = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const [kind, setKind] = useState<ReportKind>(KINDS[0]!);
  const [sending, setSending] = useState(false);

  // In the sheet's place, so closing the camera is back to the walk.
  const photograph = () => router.replace("/contribute");

  const send = async () => {
    if (!lat || !lng) {
      Alert.alert(t.report.noLocation);
      return;
    }
    setSending(true);
    try {
      // Nobody signed in: a temporary account (lib/auth.tsx).
      await ensureAccount();
      await createReport({
        kind,
        location: { lat: Number(lat), lng: Number(lng) },
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
      Alert.alert(kind === "damaged" ? t.report.sentDamaged : t.report.sent);
    } catch (error) {
      console.error("Could not send the report:", error);
      setSending(false);
      Alert.alert(t.report.failed);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          onPress={photograph}
          disabled={sending}
          accessibilityRole="button"
          accessibilityLabel={t.report.photo.title}
          style={styles.scan}
        >
          <SymbolView
            name="camera.viewfinder"
            size={26}
            tintColor={paneColors.ink}
          />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          {t.report.title}
        </Text>
      </View>

      <View style={styles.kinds} accessibilityRole="radiogroup">
        {KINDS.map((option) => (
          <Pressable
            key={option}
            onPress={() => {
              void Haptics.selectionAsync();
              setKind(option);
            }}
            disabled={sending}
            accessibilityRole="radio"
            accessibilityState={{ checked: kind === option }}
            style={[styles.kind, kind === option && styles.chosen]}
          >
            <Text style={styles.kindTitle}>{t.report.kinds[option].title}</Text>
            <Text style={styles.hint}>{t.report.kinds[option].hint}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => {
            if (kind === "missing_from_map") photograph();
            else void send();
          }}
          disabled={sending}
          accessibilityRole="button"
          accessibilityState={{ busy: sending }}
          style={[styles.action, styles.send]}
        >
          {sending ? (
            <ActivityIndicator color={paneColors.ink} />
          ) : (
            <Text style={styles.sendText}>{t.report.send}</Text>
          )}
        </Pressable>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          style={styles.action}
        >
          <Text style={styles.cancelText}>{t.report.close}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // As tall as its contents: the sheet fits them (app/_layout.tsx).
  screen: {
    padding: 20,
    paddingTop: 28,
    gap: 15,
    backgroundColor: paneColors.brown,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  scan: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: paneColors.sun,
  },
  // "left" is the start side: React Native swaps it in right-to-left.
  title: {
    flex: 1,
    color: paneColors.light,
    fontSize: 24,
    fontWeight: "500",
    textAlign: "left",
  },
  kinds: { gap: 9 },
  kind: {
    minHeight: 60,
    justifyContent: "center",
    gap: 2,
    paddingVertical: 8,
    paddingHorizontal: 22,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: paneColors.light,
  },
  chosen: { backgroundColor: paneColors.sun },
  kindTitle: {
    color: paneColors.ink,
    fontSize: 18,
    fontWeight: "500",
    textAlign: "left",
  },
  hint: { color: paneColors.ink, fontSize: 14, textAlign: "left" },
  actions: { flexDirection: "row", alignItems: "center", gap: 12 },
  action: {
    flex: 1,
    minHeight: 49,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderCurve: "continuous",
  },
  send: { backgroundColor: paneColors.sun },
  sendText: { color: paneColors.ink, fontSize: 17, fontWeight: "500" },
  cancelText: { color: paneColors.sun, fontSize: 17 },
});
