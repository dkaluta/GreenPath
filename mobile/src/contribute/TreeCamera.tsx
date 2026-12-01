import { MAX_PHOTO_ACCURACY_M } from "@shared/schemas/contribution";
import type { Point } from "@shared/schemas/report";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fill, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { useLocation } from "@/map/location";

/** A photo taken just now, with where and when. */
export type Shot = {
  /** The JPEG, a file:// uri in the app's cache. */
  uri: string;
  photoLocation: Point;
  accuracyM: number;
  capturedAt: string;
};

/** A location fix older than this, in milliseconds, is not used. */
const MAX_FIX_AGE_MS = 30_000;

/** Big enough to tell a species, small enough for the 5 MB upload limit. */
const SIZES = ["1920x1080", "High", "Photo"];

/**
 * The camera for reporting a tree: the live viewfinder only, never the
 * photo library, so every photo is taken there and then. The shutter
 * waits for a location precise to 50 m, read at the moment the photo is
 * taken (the geotag). Always dark, like the web's camera
 * (client/features/contributions/TreeCamera.tsx).
 */
export function TreeCamera({
  onCapture,
  onCancel,
}: {
  onCapture: (shot: Shot) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  /** The shutter found the last location fix too old. */
  const [stale, setStale] = useState(false);

  // The person pressed "report a tree", so asking is fine.
  const location = useLocation(true, Location.Accuracy.BestForNavigation);
  const { request } = location;
  useEffect(request, [request]);
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain)
      void requestPermission();
  }, [permission, requestPermission]);

  const fix = location.status === "found" ? location : null;
  const precise =
    fix !== null &&
    fix.accuracy !== null &&
    fix.accuracy <= MAX_PHOTO_ACCURACY_M;

  async function shoot() {
    if (!camera.current || !ready || !fix || !precise || busy) return;
    if (Date.now() - fix.timestamp > MAX_FIX_AGE_MS) {
      setStale(true);
      return;
    }
    setStale(false);
    setBusy(true);
    // The geotag is read at the shutter, before the photo is processed.
    const photoLocation = { lat: fix.point.lat, lng: fix.point.lng };
    const accuracyM = fix.accuracy!;
    const capturedAt = new Date().toISOString();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const photo = await camera.current.takePictureAsync({
        quality: 0.7,
        exif: false,
      });
      if (photo?.uri)
        onCapture({ uri: photo.uri, photoLocation, accuracyM, capturedAt });
    } catch {
      // The camera went away; the person can press again.
    } finally {
      setBusy(false);
    }
  }

  const denied = permission !== null && !permission.granted;
  let status: string;
  if (location.status === "denied") status = t.contribute.camera.locationDenied;
  else if (!precise || stale || !fix) status = t.contribute.camera.locating;
  else
    status = fill(t.contribute.camera.accuracy, {
      distance: words.formatDistance(Math.round(fix.accuracy!)),
    });

  return (
    <View style={styles.screen}>
      {permission?.granted ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          mode="picture"
          animateShutter
          pictureSize={size}
          onCameraReady={() => {
            setReady(true);
            void camera.current
              ?.getAvailablePictureSizesAsync()
              .then((sizes) => setSize(SIZES.find((s) => sizes.includes(s))))
              .catch(() => {});
          }}
          onMountError={() => setReady(false)}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title} accessibilityRole="header">
          {t.contribute.camera.title}
        </Text>
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={t.contribute.cancel}
          style={styles.close}
          hitSlop={8}
        >
          <SymbolView name="xmark" size={18} tintColor="#ffffff" />
        </Pressable>
      </View>

      <View style={styles.middle} pointerEvents="box-none">
        <View style={styles.frame} pointerEvents="none" />
        {denied ? (
          <Pressable
            onPress={() => void Linking.openSettings()}
            accessibilityRole="button"
          >
            <Text style={styles.alert}>{t.contribute.camera.noCamera}</Text>
          </Pressable>
        ) : null}
        <Text style={styles.hint}>{t.contribute.camera.hint}</Text>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
        <Text
          style={location.status === "denied" ? styles.alert : styles.status}
          accessibilityLiveRegion="polite"
        >
          {status}
        </Text>
        <Pressable
          onPress={() => void shoot()}
          disabled={!ready || !precise || busy}
          accessibilityRole="button"
          accessibilityLabel={t.contribute.camera.shutter}
          accessibilityState={{ disabled: !ready || !precise, busy }}
          style={[styles.shutter, (!ready || !precise) && styles.shutterOff]}
        >
          {busy ? (
            <ActivityIndicator color="#1a2120" />
          ) : (
            <View style={styles.shutterInner} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Always dark, whatever the theme.
  screen: { flex: 1, backgroundColor: "#000000" },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  title: { color: "#ffffff", fontSize: 17, fontWeight: "600" },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  middle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  frame: {
    position: "absolute",
    top: 32,
    bottom: 32,
    left: 32,
    right: 32,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
    borderRadius: 24,
  },
  hint: {
    color: "#ffffff",
    fontSize: 15,
    textAlign: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    overflow: "hidden",
  },
  alert: {
    color: "#ff8a80",
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  bottom: {
    alignItems: "center",
    gap: 16,
    paddingTop: 16,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  status: { color: "#ffffff", fontSize: 15, textAlign: "center" },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterOff: { opacity: 0.4 },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#ffffff",
  },
});
