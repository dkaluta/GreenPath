import type { WalkAlert, WalkAlertKey } from "@shared/schemas/walkAlert";
import { LANG } from "../../lib/config";

/*
 * The walk's alert, for a tree to verify coming up (NavigatePage, the
 * "עץ לאימות" panel): a short chime, a buzz, and, when the page is not
 * in view (another app, or the screen locked), a notification.
 *
 * Browsers allow sound and notifications only after a tap, so "יוצאים"
 * on the route screen calls primeWalkAlerts() first: it wakes the audio
 * and asks once whether the walk may notify.
 *
 * There are two sounds, one for a tree to verify and one for a turn (the
 * work table's "צליל לפנייה וצליל לעץ"). The tree's is a recording, three
 * short ticks (client/public/sounds/tree.wav; the phone apps have the same
 * file in mobile/modules/voice-audio). The turn's is still drawn here: for
 * a file instead, put it beside the tree's and set ALERT_SOUND_URL.
 *
 * Geofencing on the mobile web: browsers have no background geofence, and
 * a locked phone stops the page and its location (iOS at once, Android's
 * Chrome soon after). So the walk geofences itself while its page is in
 * view (watchPosition, PROMPT_M in NavigatePage), and as the page goes out
 * of view it hands the trees still ahead to the server, each with when the
 * walker should reach it at their pace (scheduleLockScreenAlerts). The
 * server sends those by Web Push (server/walkAlerts.ts) to the service
 * worker (client/public/sw.js), which shows them on the lock screen. Back
 * in view, the page takes over again (cancelLockScreenAlerts).
 *
 * Web Push needs: Android's Chrome (or Firefox), or, on an iPhone, the
 * site added to the Home Screen (iOS 16.4 on); notifications allowed; and
 * the server's VAPID keys (server/env.ts). Without any of them, the walk
 * alerts only while its page is open. See docs/12-design-review.markdown.
 */

/** Recorded sounds, served from client/public; null: the drawn chime. */
export const ALERT_SOUND_URL: Record<AlertKind, string | null> = {
  tree: "/sounds/tree.wav",
  turn: null,
};

/** The recordings, decoded and ready to play. */
const recordings = new Map<AlertKind, AudioBuffer>();

/**
 * Fetches the recordings ahead of the walk. They play through the audio
 * that the tap on "יוצאים" woke, not an <audio> element: iPhones refuse an
 * element that starts without a tap, as an alert does.
 */
async function loadRecordings(context: AudioContext) {
  await Promise.all(
    (Object.keys(ALERT_SOUND_URL) as AlertKind[]).map(async (kind) => {
      const url = ALERT_SOUND_URL[kind];
      if (!url || recordings.has(kind)) return;
      const response = await fetch(url);
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      recordings.set(kind, await context.decodeAudioData(bytes));
    }),
  );
}

let audio: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (audio) return audio;
  const Context =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Context) return null;
  try {
    audio = new Context();
  } catch {
    audio = null;
  }
  return audio;
}

/**
 * Call from a tap (the walk's "יוצאים"): unlocks the sound and asks to
 * notify, once. Never throws, and never waits on the answer.
 */
export function primeWalkAlerts() {
  const context = audioContext();
  void context?.resume().catch(() => {});
  if (context) void loadRecordings(context).catch(() => {});
  if (!("Notification" in window)) return;
  const asked =
    Notification.permission === "default" &&
    typeof Notification.requestPermission === "function"
      ? Promise.resolve(Notification.requestPermission())
      : Promise.resolve(Notification.permission);
  void asked
    .then((answer) => (answer === "granted" ? subscribeToPush() : null))
    .catch(() => null);
}

/** This browser's push subscription for the walk's alerts, once made. */
let subscription: Promise<PushSubscription | null> | null = null;

/**
 * Subscribes this browser to the server's pushes (once a page load):
 * registers the service worker and asks the push service. Null where Web
 * Push is not on offer (an iPhone's Safari outside the Home Screen, or
 * no VAPID key on the server).
 */
export function subscribeToPush(): Promise<PushSubscription | null> {
  subscription ??= (async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window))
      return null;
    const response = await fetch("/api/walk-alerts/key");
    if (!response.ok) return null;
    const { key } = (await response.json()) as WalkAlertKey;
    if (!key) return null;
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    if (existing) return existing;
    return registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: fromBase64Url(key),
    });
  })().catch(() => null);
  return subscription;
}

/**
 * The trees still ahead, for the server to push while the page is out of
 * view (the screen locked, say). Replaces any alerts sent before.
 */
export async function scheduleLockScreenAlerts(
  alerts: Omit<WalkAlert, "lang">[],
) {
  if (alerts.length === 0) return cancelLockScreenAlerts();
  const sub = await allowedSubscription();
  if (!sub) return;
  await fetch("/api/walk-alerts", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      subscription: sub.toJSON(),
      alerts: alerts.map((alert) => ({ ...alert, lang: LANG })),
    }),
    // The page is going out of view: the request goes on without it.
    keepalive: true,
  }).catch(() => {});
}

/** No lock-screen alerts: the page is in view, or the walk is over. */
export async function cancelLockScreenAlerts() {
  const sub = await allowedSubscription();
  if (!sub) return;
  await fetch("/api/walk-alerts", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
    keepalive: true,
  }).catch(() => {});
}

/** The subscription, found again after a reload if pushes are allowed. */
function allowedSubscription() {
  if (subscription) return subscription;
  if ("Notification" in window && Notification.permission === "granted")
    return subscribeToPush();
  return Promise.resolve(null);
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/**
 * What the alert is for, which says how it sounds: a tree to verify (three
 * quick ticks) or a turn (two at one pitch), so the two can be told apart
 * from a pocket.
 */
export type AlertKind = "tree" | "turn";

/** The chime, a buzz, and a notification if the page is out of view. */
export function walkAlert({
  kind = "tree",
  title,
  body,
  tag,
}: {
  kind?: AlertKind;
  title: string;
  body: string;
  /** One notification per tree or turn: the same tag replaces, not stacks. */
  tag: string;
}) {
  playChime(kind);
  navigator.vibrate?.(kind === "turn" ? 200 : [120, 80, 120]);
  if (document.visibilityState !== "hidden") return;
  void showNotification(title, body, tag);
}

/** The notes of each sound: [frequency in Hz, start in seconds]. */
const CHIMES: Record<AlertKind, readonly (readonly [number, number])[]> = {
  // A tree, if its recording did not load: two rising notes, E5 then C6.
  tree: [
    [659.25, 0],
    [1046.5, 0.14],
  ],
  // A turn: a double tick, lower, both A4.
  turn: [
    [440, 0],
    [440, 0.12],
  ],
};

/** Plays the alert sound; silent where the browser does not allow it. */
export function playChime(kind: AlertKind = "tree") {
  const context = audioContext();
  if (!context || context.state === "closed") return;
  const recording = recordings.get(kind);
  if (recording) {
    const source = context.createBufferSource();
    source.buffer = recording;
    source.connect(context.destination);
    source.start();
    return;
  }
  const start = context.currentTime + 0.01;
  for (const [frequency, at] of CHIMES[kind]) {
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.type = "sine";
    tone.frequency.value = frequency;
    level.gain.setValueAtTime(0, start + at);
    level.gain.linearRampToValueAtTime(0.18, start + at + 0.02);
    level.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.5);
    tone.connect(level).connect(context.destination);
    tone.start(start + at);
    tone.stop(start + at + 0.55);
  }
}

async function showNotification(title: string, body: string, tag: string) {
  if (!("Notification" in window) || Notification.permission !== "granted")
    return;
  const options: NotificationOptions = {
    body,
    tag,
    icon: "/icons/icon-192.png",
    lang: document.documentElement.lang,
    dir: document.documentElement.dir === "rtl" ? "rtl" : "ltr",
  };
  try {
    // Chrome on Android only shows them through a service worker.
    const registration = await navigator.serviceWorker?.getRegistration("/");
    if (registration) {
      await registration.showNotification(title, options);
      return;
    }
    const shown = new Notification(title, options);
    shown.onclick = () => {
      window.focus();
      shown.close();
    };
  } catch {
    // No notifications here (Chrome on Android without a worker, say).
  }
}
