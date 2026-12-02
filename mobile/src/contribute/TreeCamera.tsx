import { MAX_PHOTO_ACCURACY_M } from "@shared/schemas/contribution";
import type { Point } from "@shared/schemas/report";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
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

/** A photo taken just now, with where and when. */
export type Shot = {
  /** The JPEG, a file:// uri in the app's cache. */
  uri: string;
  photoLocation: Point;
  accuracyM: number;
  capturedAt: string;
};

/** A location fix further than this from the photo, in milliseconds, is not used. */
const MAX_FIX_AGE_MS = 30_000;

/** The longer side, in pixels: enough to tell a species, well under the 5 MB upload limit. */
const MAX_SIDE_PX = 1920;

type Fix = { point: Point; accuracy: number; timestamp: number };

/** A photo back from the camera, waiting for a precise location. */
type Held = { uri: string; takenAt: number };

type Phase =
  /** Asking for permissions, or the system camera is open. */
  | "camera"
  /** The photo is taken; waiting for a precise location. */
  | "locating"
  /** No precise location came in time: the photo has to be taken again. */
  | "late"
  | "noCamera"
  | "noLocation";

function precise(fix: Fix | null): fix is Fix {
  return fix !== null && fix.accuracy <= MAX_PHOTO_ACCURACY_M;
}

/** Smaller, and without the metadata the camera adds. */
async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const landscape = asset.width >= asset.height;
  const longest = Math.max(asset.width, asset.height);
  const context = ImageManipulator.manipulate(asset.uri);
  if (longest > MAX_SIDE_PX)
    context.resize(
      landscape ? { width: MAX_SIDE_PX } : { height: MAX_SIDE_PX },
    );
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    compress: 0.75,
    format: SaveFormat.JPEG,
  });
  return saved.uri;
}

/**
 * The camera for reporting a tree: the phone's own camera screen, never
 * the photo library, so every photo is taken there and then. The location
 * is followed from before the camera opens, and the photo is geotagged
 * with a fix precise to 50 m from within 30 s of it; until one comes in,
 * this screen waits. Always dark, like the web's camera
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
  const [phase, setPhase] = useState<Phase>("camera");
  const [fix, setFix] = useState<Fix | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const latest = useRef<Fix | null>(null);
  const done = useRef(false);
  // The latest callbacks, so the camera opens once and not on each render.
  const callbacks = useRef({ onCapture, onCancel });
  useEffect(() => {
    callbacks.current = { onCapture, onCancel };
  });

  const finish = useCallback((photo: Held, at: Fix) => {
    if (done.current) return;
    done.current = true;
    callbacks.current.onCapture({
      uri: photo.uri,
      photoLocation: at.point,
      accuracyM: at.accuracy,
      capturedAt: new Date(photo.takenAt).toISOString(),
    });
  }, []);

  const open = useCallback(async () => {
    setPhase("camera");
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setPhase("noCamera");
      return;
    }
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        cameraType: ImagePicker.CameraType.back,
        allowsEditing: false,
        exif: false,
        quality: 0.9,
      });
    } catch {
      setPhase("noCamera");
      return;
    }
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) {
      callbacks.current.onCancel();
      return;
    }
    const takenAt = Date.now();
    const near = latest.current;
    let uri = asset.uri;
    try {
      uri = await shrink(asset);
    } catch {
      // Keep the camera's own JPEG.
    }
    const photo = { uri, takenAt };
    if (precise(near) && Math.abs(near.timestamp - takenAt) <= MAX_FIX_AGE_MS)
      finish(photo, near);
    else {
      setHeld(photo);
      setPhase("locating");
    }
  }, [finish]);

  // Follow the location from before the camera opens, so a precise fix is
  // there when the photo is taken; then open the camera.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (!permission.granted) {
        setPhase("noLocation");
        return;
      }
      try {
        const subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            distanceInterval: 0,
            timeInterval: 1000,
          },
          ({ coords, timestamp }) => {
            if (coords.accuracy === null) return;
            const next = {
              point: { lat: coords.latitude, lng: coords.longitude },
              accuracy: coords.accuracy,
              timestamp,
            };
            latest.current = next;
            setFix(next);
          },
        );
        if (cancelled) subscription.remove();
        else stop = () => subscription.remove();
      } catch {
        // No fix yet; the photo waits for one below.
      }
      if (!cancelled) void open();
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [open]);

  // A photo waiting for a precise fix: take the first one within 30 s.
  useEffect(() => {
    if (!held || phase !== "locating") return;
    if (precise(fix) && fix.timestamp <= held.takenAt + MAX_FIX_AGE_MS) {
      finish(held, fix);
      return;
    }
    const wait = held.takenAt + MAX_FIX_AGE_MS - Date.now();
    const timer = setTimeout(() => setPhase("late"), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [held, phase, fix, finish]);

  function retake() {
    setHeld(null);
    void open();
  }

  let status: string | null = null;
  if (phase === "locating" || phase === "late")
    status = precise(fix)
      ? fill(t.contribute.camera.accuracy, {
          distance: words.formatDistance(Math.round(fix.accuracy)),
        })
      : t.contribute.camera.locating;

  return (
    <View style={styles.screen}>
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

      <View style={[styles.middle, { paddingBottom: insets.bottom + 24 }]}>
        {phase === "noLocation" ? (
          <Pressable
            onPress={() => void Linking.openSettings()}
            accessibilityRole="button"
          >
            <Text style={styles.alert}>
              {t.contribute.camera.locationDenied}
            </Text>
          </Pressable>
        ) : null}
        {phase === "noCamera" ? (
          <>
            <Pressable
              onPress={() => void Linking.openSettings()}
              accessibilityRole="button"
            >
              <Text style={styles.alert}>{t.contribute.camera.noCamera}</Text>
            </Pressable>
            <Pressable
              onPress={retake}
              accessibilityRole="button"
              style={styles.button}
            >
              <Text style={styles.buttonText}>
                {t.contribute.camera.shutter}
              </Text>
            </Pressable>
          </>
        ) : null}
        {phase === "camera" || phase === "locating" ? (
          <ActivityIndicator color="#ffffff" />
        ) : null}
        {status ? (
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {status}
          </Text>
        ) : null}
        {phase === "locating" || phase === "late" ? (
          <Pressable
            onPress={retake}
            accessibilityRole="button"
            style={styles.button}
          >
            <Text style={styles.buttonText}>{t.contribute.place.retake}</Text>
          </Pressable>
        ) : null}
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
  alert: {
    color: "#ff8a80",
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  status: { color: "#ffffff", fontSize: 15, textAlign: "center" },
  button: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: "#ffffff",
  },
  buttonText: { color: "#1a2120", fontSize: 16, fontWeight: "600" },
});
