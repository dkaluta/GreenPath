import { MAX_PHOTO_ACCURACY_M } from "@shared/schemas/contribution";
import type { Point } from "@shared/schemas/report";
import { useEffect, useRef, useState } from "react";
import { useUserLocation } from "../map";
import { CloseIcon } from "../verifications/icons";
import { frameToJpeg } from "../verifications/photo";
import { fill, formatDistance } from "../walks/format";
import { t } from "../../lib/i18n";
import styles from "../../pages/navigate/CapturePage.module.css";

/** A photo taken just now, with where and when. */
export type Shot = {
  file: File;
  photoLocation: Point;
  accuracyM: number;
  capturedAt: string;
};

/** A location fix older than this, in milliseconds, is not used. */
const MAX_FIX_AGE_MS = 30_000;

/**
 * The camera for reporting a tree: the live viewfinder only, never the
 * gallery or the file picker, so every photo is taken there and then. The
 * shutter waits for a precise location, which is read at the moment the
 * photo is taken (the geotag). Always dark, like the verification camera,
 * whose styles it shares.
 */
export function TreeCamera({
  onCapture,
  onCancel,
}: {
  onCapture: (shot: Shot) => void;
  onCancel: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<"starting" | "live" | "unavailable">(
    "starting",
  );
  const [busy, setBusy] = useState(false);
  /** The shutter found the last location fix too old. */
  const [stale, setStale] = useState(false);
  // The person pressed "report a tree", so asking for the location is fine.
  const location = useUserLocation({ auto: false });
  const { start } = location;
  useEffect(() => start(), [start]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamera("unavailable");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => undefined);
        }
        setCamera("live");
      } catch {
        setCamera("unavailable");
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const { position, accuracy, timestamp, error } = location;
  // The watch keeps sending fixes; how fresh the last one is gets checked
  // at the shutter.
  const precise =
    position !== null && accuracy !== null && accuracy <= MAX_PHOTO_ACCURACY_M;

  async function shoot() {
    if (!video.current?.videoWidth || !precise || !position || !accuracy)
      return;
    if (timestamp === null || Date.now() - timestamp > MAX_FIX_AGE_MS) {
      setStale(true);
      return;
    }
    setStale(false);
    setBusy(true);
    // Read the geotag before the JPEG is made, at the shutter.
    const photoLocation = { lat: position[1], lng: position[0] };
    const capturedAt = new Date().toISOString();
    const file = await frameToJpeg(video.current).catch(() => null);
    setBusy(false);
    if (file)
      onCapture({ file, photoLocation, accuracyM: accuracy, capturedAt });
  }

  let status: string | null = null;
  if (error === "denied") status = t.contribute.camera.locationDenied;
  else if (!precise || stale) status = t.contribute.camera.locating;
  else if (accuracy !== null)
    status = fill(t.contribute.camera.accuracy, {
      distance: formatDistance(Math.round(accuracy)),
    });

  return (
    <div className={styles.screen}>
      <video
        ref={video}
        className={styles.video}
        playsInline
        muted
        hidden={camera !== "live"}
      />

      <div className={styles.top}>
        <span className={styles.step}>{t.contribute.camera.title}</span>
        <button
          type="button"
          className={styles.close}
          aria-label={t.contribute.cancel}
          onClick={onCancel}
        >
          <CloseIcon size={20} />
        </button>
      </div>

      <div className={styles.frame} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className={styles.middle}>
        {camera === "unavailable" ? (
          <p role="alert" className={styles.message}>
            {t.contribute.camera.noCamera}
          </p>
        ) : null}
        <p className={styles.hint}>{t.contribute.camera.hint}</p>
      </div>

      <div className={styles.bottom}>
        <p
          role={error === "denied" ? "alert" : "status"}
          className={error === "denied" ? styles.error : styles.status}
        >
          {status}
        </p>
        <button
          type="button"
          className={styles.shutter}
          aria-label={t.contribute.camera.shutter}
          disabled={camera !== "live" || !precise || busy}
          aria-busy={busy}
          onClick={() => void shoot()}
        >
          <span className={styles.shutterInner} />
        </button>
      </div>
    </div>
  );
}
