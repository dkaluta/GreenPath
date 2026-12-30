import type { ReportKind } from "@shared/schemas/report";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ActionSheetIOS, Alert } from "react-native";
import { createReport } from "@/lib/api";
import { ensureAccount } from "@/lib/auth";
import { t } from "@/lib/i18n";

/** The quick reports, in the web sheet's order (client/pages/navigate/ReportPage.tsx). */
const KINDS: ReportKind[] = ["missing_from_map", "no_shade", "damaged"];

/**
 * "מה רואים כאן?" on the walk, as the web's report sheet: photograph a tree
 * first, then the reports sent at once from where the person stands.
 */
export function openReportSheet(here: { lat: number; lng: number } | null) {
  const options = [
    t.report.photo.title,
    ...KINDS.map((kind) => t.report.kinds[kind].title),
    t.report.close,
  ];
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: t.report.title,
      options,
      cancelButtonIndex: options.length - 1,
    },
    (index) => {
      if (index === 0) {
        router.push("/contribute");
        return;
      }
      const kind = KINDS[index - 1];
      if (kind) void send(kind, here);
    },
  );
}

async function send(
  kind: ReportKind,
  here: { lat: number; lng: number } | null,
) {
  if (!here) {
    Alert.alert(t.report.noLocation);
    return;
  }
  try {
    // Nobody signed in: a temporary account (lib/auth.tsx).
    await ensureAccount();
    await createReport({ kind, location: here });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(kind === "damaged" ? t.report.sentDamaged : t.report.sent);
  } catch (error) {
    console.error("Could not send the report:", error);
    Alert.alert(t.report.failed);
  }
}
