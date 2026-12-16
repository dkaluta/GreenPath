import { MAX_PHOTO_ACCURACY_M } from "@shared/schemas/contribution";
import type { Point } from "@shared/schemas/report";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/theme/type";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art } from "@/art/TreeArt";
import { fill, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { normalizePhoto } from "./treePhoto";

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
  /** Writing the JPEG with its geotag. */
  | "saving"
  /** The JPEG could not be written: the photo has to be taken again. */
  | "failed"
  | "noCamera"
  | "noLocation";

function precise(fix: Fix | null): fix is Fix {
  return fix !== null && fix.accuracy <= MAX_PHOTO_ACCURACY_M;
}

/**
 * The camera for reporting a tree: the phone's own camera screen, never
 * the photo library, so every photo is taken there and then. The location
 * is followed from before the camera opens, and the photo is geotagged
 * with a fix precise to 50 m from within 30 s of it; until one comes in,
 * this screen waits. The photo is then rewritten as a plain sRGB JPEG
 * with that geotag in its EXIF (./treePhoto.ts). Always dark, like the
 * web's camera (client/features/contributions/TreeCamera.tsx).
 *
 * With `demoAt` (demo mode's made-up tree, shared/demo.ts), no location is
 * asked or waited for: the camera opens at once and the photo is tagged
 * with the tree's own place, so the demo works indoors and away from it.
 */
export function TreeCamera({
  onCapture,
  onCancel,
  demoAt,
}: {
  onCapture: (shot: Shot) => void;
  onCancel: () => void;
  demoAt?: Point | null;
}) {
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>("camera");
  const [fix, setFix] = useState<Fix | null>(null);
  /** The photo just taken, shown darkened while it waits and is saved. */
  const [taken, setTaken] = useState<string | null>(null);
  const { height } = useWindowDimensions();
  const latest = useRef<Fix | null>(null);
  const done = useRef(false);
  /** A photo waiting for a precise fix, and when it stops waiting. */
  const held = useRef<{
    photo: Held;
    late: ReturnType<typeof setTimeout>;
  } | null>(null);
  // The latest callbacks, so the camera opens once and not on each render.
  const callbacks = useRef({ onCapture, onCancel });
  useEffect(() => {
    callbacks.current = { onCapture, onCancel };
  });
  // Read once: the camera opens once.
  const demo = useRef(demoAt ?? null);

  const finish = useCallback(async (photo: Held, at: Fix) => {
    if (done.current) return;
    done.current = true;
    setPhase("saving");
    let uri: string;
    try {
      uri = await normalizePhoto(photo.uri, {
        lat: at.point.lat,
        lng: at.point.lng,
        accuracyM: at.accuracy,
        takenAt: photo.takenAt,
      });
    } catch {
      // Never the camera's own file, with its extra metadata.
      done.current = false;
      setPhase("failed");
      return;
    }
    callbacks.current.onCapture({
      uri,
      photoLocation: at.point,
      accuracyM: at.accuracy,
      capturedAt: new Date(photo.takenAt).toISOString(),
    });
  }, []);

  const open = useCallback(async () => {
    setPhase("camera");
    setTaken(null);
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
        quality: 1,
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
    setTaken(asset.uri);
    const near = latest.current;
    const photo = { uri: asset.uri, takenAt };
    if (demo.current) {
      void finish(photo, {
        point: demo.current,
        accuracy: 0,
        timestamp: takenAt,
      });
      return;
    }
    if (precise(near) && Math.abs(near.timestamp - takenAt) <= MAX_FIX_AGE_MS)
      void finish(photo, near);
    else {
      const late = setTimeout(
        () => {
          held.current = null;
          setPhase("late");
        },
        Math.max(0, takenAt + MAX_FIX_AGE_MS - Date.now()),
      );
      held.current = { photo, late };
      setPhase("locating");
    }
  }, [finish]);

  // Follow the location from before the camera opens, so a precise fix is
  // there when the photo is taken; then open the camera.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    void (async () => {
      if (demo.current) {
        void open();
        return;
      }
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
            // A photo waiting for a precise fix takes the first within 30 s.
            const waiting = held.current;
            if (
              waiting &&
              precise(next) &&
              next.timestamp <= waiting.photo.takenAt + MAX_FIX_AGE_MS
            ) {
              clearTimeout(waiting.late);
              held.current = null;
              void finish(waiting.photo, next);
            }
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
      if (held.current) clearTimeout(held.current.late);
    };
  }, [open, finish]);

  function retake() {
    if (held.current) clearTimeout(held.current.late);
    held.current = null;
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
      {/* The photo just taken, darkened, with the dashed tree over it
          (Figma "Ready for dev", 1058:816: "החשכת תמונה שצולמה"). */}
      {taken ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Image
            source={{ uri: taken }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          <View style={[StyleSheet.absoluteFill, styles.scrim]} />
          <View style={styles.guide}>
            <Art name="camera-guide" height={height * 0.5} color="#ffffff" />
          </View>
        </View>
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

      <View
        style={[
          styles.middle,
          taken ? styles.bottom : null,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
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
        {phase === "camera" || phase === "locating" || phase === "saving" ? (
          <ActivityIndicator color="#ffffff" />
        ) : null}
        {status ? (
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {status}
          </Text>
        ) : null}
        {phase === "locating" || phase === "late" || phase === "failed" ? (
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
  scrim: { backgroundColor: "rgba(0, 0, 0, 0.55)" },
  guide: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  bottom: { justifyContent: "flex-end" },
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
