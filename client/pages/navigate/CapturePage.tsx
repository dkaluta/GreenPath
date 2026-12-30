import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Navigate, useNavigate } from "react-router";
import { useToast } from "../../components";
import { MapScreen, useBack, useUserLocation } from "../../features/map";
import {
  discardUpload,
  type UploadedPhoto,
  useCreateVerification,
  useUploadPhoto,
} from "../../features/verifications/hooks";
import {
  clearFlow,
  currentFlow,
  phoneFields,
  readFlow,
  type VerifyFlow,
  writeFlow,
} from "../../features/verifications/flow";
import guide from "../../features/verifications/art/camera-guide.svg";
import { identifyPhoto } from "../../features/verifications/identify";
import { BackIcon, TrashIcon } from "../../features/verifications/icons";
import { fileToJpeg, frameToJpeg } from "../../features/verifications/photo";
import { currentPosition } from "../../features/reports/hooks";
import { awardLine } from "../../features/points/words";
import { NoConnection } from "../../features/verifications/NoConnection";
import { usePhotoStep } from "../../features/verifications/usePhotoStep";
import { ApiRequestError } from "../../lib/api";
import { afterCheck } from "../../features/routes/keptRoute";
import { useAccount, useAuth } from "../../lib/auth";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./CapturePage.module.css";

type Camera = "starting" | "live" | "unavailable";
type Geotag = NonNullable<UploadedPhoto["geotag"]>;

/** A location fix older than this, in milliseconds, is not used. */
const MAX_FIX_AGE_MS = 30_000;

/**
 * Figma "Ready for dev", 1058:816 ("צילום עץ לאימות"): the camera, full
 * screen, with a dashed tree to frame the tree in, a round shutter and a
 * back chevron. Once taken, the photo shows darkened under the dashed tree
 * while it uploads. One photo of the whole tree (since 28.11
 * there is no second step for the leaves); it uploads as soon as it is
 * taken, and the checking screen follows. "No tree here" records that
 * answer and goes back to navigating.
 *
 * Every photo is tagged with where the phone was at the shutter, to tell
 * which tree it is of (features/verifications/identify.ts). Without a fix
 * it goes untagged: the shutter never waits for one.
 *
 * Uses the live camera (getUserMedia) where the browser allows it, and
 * falls back to the phone's own camera app through
 * <input type="file" capture="environment">.
 *
 * With no tree being checked (back here once it was, say) there is nothing
 * to photograph, so back to the map or the walk.
 */
export default function CapturePage() {
  const [checking] = useState(() => readFlow() !== null);
  return checking ? <Capture /> : <Navigate to={afterCheck()} replace />;
}

function Capture() {
  const navigate = useNavigate();
  // The map or the walk that asked about the tree.
  const close = useBack("/navigate/stop");
  const { ensureAccount } = useAuth();
  const { user, failed, retry } = useAccount();
  const toast = useToast();
  const upload = useUploadPhoto();
  const verify = useCreateVerification();

  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<Camera>("starting");
  const [flow, setFlow] = useState(currentFlow);
  const [error, setError] = useState<string | null>(null);
  /** The photo just taken, as an object URL, while it uploads. */
  const [taken, setTaken] = useState<string | null>(null);
  /** Its upload, started at once so "use" is quick; null once deleted. */
  const pending = useRef<Promise<UploadedPhoto> | null>(null);
  /** Where the phone was at the photo, asked for as it is taken. */
  const phone = useRef<Promise<VerifyFlow["phone"]>>(Promise.resolve(null));
  /** "No tree here" pressed: finding where the phone is. */
  const [locating, setLocating] = useState(false);
  /** "Use photo" pressed: waiting on the upload, then on to checking. */
  const [sending, setSending] = useState(false);
  /** Where the photo just taken was taken. */
  const geotag = useRef<Geotag | null>(null);
  const here = useUserLocation({ auto: false });
  const { start: locate } = here;
  useEffect(() => {
    if (user) locate();
  }, [user, locate]);

  // Back here from the match: that photo is not used, a new one is taken.
  useEffect(() => {
    const before = currentFlow();
    if (!before.treePhoto) return;
    void discardUpload(before.treePhoto.path);
    writeFlow({ ...before, treePhoto: null });
  }, []);

  useEffect(
    () => () => {
      if (taken) URL.revokeObjectURL(taken);
    },
    [taken],
  );

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    async function start() {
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
        // Refused, no camera, or not a secure page.
        setCamera("unavailable");
      }
    }

    void start();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  /**
   * The photo shows with "delete" and "use photo"; it uploads meanwhile,
   * so using it is quick, and deleting it takes the upload back.
   */
  function submitPhoto(file: File | null, takenAt: Geotag | null) {
    if (!file) return;
    geotag.current = takenAt;
    setError(null);
    setTaken(URL.createObjectURL(file));
    step.taken();
    // The fix of the shutter itself, when there was one.
    phone.current = takenAt
      ? Promise.resolve({
          lat: takenAt.lat,
          lng: takenAt.lng,
          accuracy: takenAt.accuracy_m,
        })
      : currentPosition(8000);
    // A quick shutter can come before the temporary account.
    const done = ensureAccount().then(() => upload.mutateAsync(file));
    done.catch(() => undefined);
    pending.current = done;
  }

  async function keepPhoto() {
    const done = pending.current;
    if (!done) return;
    setSending(true);
    try {
      const photo = await done;
      const next = {
        ...flow,
        treePhoto: { ...photo, geotag: geotag.current },
        leavesPhoto: null,
        phone: await phone.current,
      };
      writeFlow(next);
      void identifyPhoto(next);
      setFlow(next);
      // In the photo's place: back from the match is the camera again.
      navigate("/navigate/checking", { replace: true });
    } catch (err) {
      pending.current = null;
      setTaken(null);
      setError(
        err instanceof ApiRequestError && err.status !== 500
          ? err.message
          : t.verify.capture.uploadFailed,
      );
    } finally {
      setSending(false);
    }
  }

  /** The photo gone, its uploaded copy too: the camera again. */
  function dropPhoto() {
    const done = pending.current;
    pending.current = null;
    setTaken(null);
    setError(null);
    done?.then(
      (photo) => discardUpload(photo.path),
      () => undefined,
    );
  }

  const step = usePhotoStep(dropPhoto);

  function retake() {
    step.back();
    // Without a live camera here, the phone's own camera app.
    if (camera === "unavailable") fileInput.current?.click();
  }

  /** Where the phone is now, if a fix is fresh. */
  function fixNow(): Geotag | null {
    const { position, accuracy, timestamp } = here;
    if (!position || accuracy === null || timestamp === null) return null;
    if (Date.now() - timestamp > MAX_FIX_AGE_MS) return null;
    return { lat: position[1], lng: position[0], accuracy_m: accuracy };
  }

  async function shoot() {
    if (camera === "live" && video.current?.videoWidth) {
      // Read at the shutter, before the JPEG is made.
      const at = fixNow();
      submitPhoto(await frameToJpeg(video.current).catch(() => null), at);
    } else {
      fileInput.current?.click();
    }
  }

  async function noTree() {
    setError(null);
    setLocating(true);
    const at = await currentPosition(8000);
    setLocating(false);
    verify.mutate(
      {
        tree_id: flow.tree.id,
        location: { lat: flow.tree.lat, lng: flow.tree.lng },
        species: flow.tree.species || null,
        street: flow.tree.street,
        answer: "no_tree",
        ...phoneFields(at),
      },
      {
        onSuccess: (saved) => {
          clearFlow();
          toast.add({
            title: t.verify.capture.noTreeSaved,
            description: awardLine(saved.award, LANG, t),
          });
          navigate(afterCheck(), { replace: true });
        },
        onError: () => setError(t.verify.match.failed),
      },
    );
  }

  if (failed) {
    return (
      <MapScreen title={t.screens.capture.title} back="/navigate/stop">
        <NoConnection onRetry={retry} />
      </MapScreen>
    );
  }

  const busy = verify.isPending || locating;

  return (
    <div className={styles.screen}>
      <video
        ref={video}
        className={styles.video}
        playsInline
        muted
        hidden={camera !== "live"}
      />

      {/* The photo just taken, darkened, while it uploads and is checked
          (Figma 1058:816, "החשכת תמונה שצולמה"). */}
      {taken ? (
        <>
          <img className={styles.taken} src={taken} alt="" />
          <span className={styles.scrim} />
        </>
      ) : null}

      <span
        className={styles.guide}
        style={{ "--art": `url("${guide}")` } as CSSProperties}
        aria-hidden="true"
      />

      <h1 className={styles.visuallyHidden}>{t.verify.capture.wholeTitle}</h1>
      <button
        type="button"
        className={styles.back}
        aria-label={t.nav.back}
        disabled={sending}
        // From the photo, back is the camera again.
        onClick={taken ? retake : close}
      >
        <BackIcon size={26} strokeWidth={2.2} className={styles.flipInRtl} />
      </button>

      <div className={styles.notes}>
        {camera === "unavailable" ? (
          <p className={styles.message}>{t.verify.capture.noCamera}</p>
        ) : null}
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
        <p role="status" className={styles.visuallyHidden}>
          {taken ? t.verify.capture.reviewHint : t.verify.capture.wholeHint}
        </p>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        capture="environment"
        className={styles.visuallyHidden}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          // A picture picked from the gallery was taken somewhere else.
          const justTaken = Date.now() - file.lastModified < 60_000;
          const at = justTaken ? fixNow() : null;
          // Scaled down when the browser can; sent as it is when not.
          void fileToJpeg(file)
            .catch(() => file)
            .then((jpeg) => submitPhoto(jpeg, at));
        }}
      />
      {taken ? (
        // The photo just taken: keep it, or delete it and take another.
        <div className={styles.review}>
          <button
            type="button"
            className={styles.deletePhoto}
            disabled={sending}
            onClick={retake}
          >
            <TrashIcon />
            {t.verify.capture.deletePhoto}
          </button>
          <button
            type="button"
            className={styles.usePhoto}
            disabled={sending}
            aria-busy={sending}
            onClick={() => void keepPhoto()}
          >
            {sending ? t.verify.capture.uploading : t.verify.capture.usePhoto}
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={styles.shutter}
            aria-label={
              camera === "live"
                ? `${t.verify.capture.shutter}: ${t.verify.capture.whole}`
                : t.verify.capture.pickPhoto
            }
            disabled={busy || camera === "starting"}
            aria-busy={upload.isPending}
            onClick={() => void shoot()}
          >
            <span className={styles.shutterInner} />
          </button>

          <button
            type="button"
            className={styles.aside}
            disabled={busy}
            onClick={() => void noTree()}
          >
            {t.verify.capture.noTree}
          </button>
        </>
      )}
    </div>
  );
}
