import { requireOptionalNativeModule } from "expo";
import { getLocales } from "expo-localization";
import * as Speech from "expo-speech";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { LANG } from "@/lib/i18n";
import {
  canSpeak,
  keepChoice,
  pickVoice,
  voiceOn,
  type VoiceChoice,
  type VoiceInfo,
} from "./voice";

/*
 * Spoken turn-by-turn, with the phone's own voices (expo-speech: iOS's
 * speech synthesizer, Android's TextToSpeech) in the app's language, an
 * Enhanced voice where the phone has one. On by itself while the sound
 * goes to earbuds or headphones, off on the speaker, and it follows when
 * that changes (modules/voice-audio); the walk screen's switch overrides
 * that until the sound moves again. While it speaks, other apps' sound is
 * lowered, not paused. The rules are in ./voice.ts.
 */

type VoiceAudioModule = {
  addListener(
    event: "onRouteChange",
    listener: (event: { headphones: boolean }) => void,
  ): { remove(): void };
  headphones(): boolean;
  duck(): Promise<void>;
  unduck(): Promise<void>;
  /** Missing from apps built before the sound was added. */
  playTree?(): Promise<void>;
};

const VoiceAudio = requireOptionalNativeModule<VoiceAudioModule>("VoiceAudio");

/** The sound of a tree to check just ahead, for when it is not spoken. */
export function playTreeSound() {
  void VoiceAudio?.playTree?.().catch(() => {});
}

/** Where the sound goes, as last heard from modules/voice-audio. */
let headphonesNow: boolean | null = null;

function subscribe(changed: () => void) {
  if (!VoiceAudio) return () => {};
  const subscription = VoiceAudio.addListener("onRouteChange", (event) => {
    headphonesNow = event.headphones;
    changed();
  });
  // Asked afresh for each walk; the events keep it up to date after.
  headphonesNow = VoiceAudio.headphones();
  changed();
  return () => subscription.remove();
}

function readHeadphones() {
  headphonesNow ??= VoiceAudio?.headphones() ?? false;
  return headphonesNow;
}

/** Whether the sound goes to earbuds or headphones, kept up to date. */
function useHeadphones() {
  return useSyncExternalStore(subscribe, readHeadphones);
}

/** The phone's voices, once; null until it has said. */
function useVoices() {
  const [voices, setVoices] = useState<VoiceInfo[] | null>(null);
  useEffect(() => {
    let live = true;
    Speech.getAvailableVoicesAsync()
      .then((list) => live && setVoices(list))
      .catch(() => live && setVoices([]));
    return () => {
      live = false;
    };
  }, []);
  return voices;
}

export function useVoice() {
  const headphones = useHeadphones();
  const voices = useVoices();
  const available = canSpeak(voices, LANG);

  // The switch's choice, for the audio route it was made on; dropped
  // while rendering once the sound moves (keepChoice).
  const [choice, setChoice] = useState<VoiceChoice>(null);
  const kept = keepChoice(choice, headphones);
  if (kept !== choice) setChoice(kept);
  const on = available && voiceOn(headphones, kept);

  const voice = voices
    ? pickVoice(
        voices,
        LANG,
        getLocales().map((locale) => locale.languageTag),
      )
    : null;

  // Other audio stays lowered from the first utterance until the last
  // one in the queue ends.
  const speaking = useRef(0);
  const finished = useCallback(() => {
    speaking.current = Math.max(0, speaking.current - 1);
    if (speaking.current === 0) void VoiceAudio?.unduck().catch(() => {});
  }, []);

  const say = useCallback(
    (text: string) => {
      if (!on || !text) return;
      speaking.current += 1;
      const speak = () =>
        Speech.speak(text, {
          language: LANG,
          voice: voice?.identifier,
          onDone: finished,
          onStopped: finished,
          onError: finished,
        });
      if (speaking.current === 1 && VoiceAudio) {
        // Speak even if the session cannot duck: lowered or not, the
        // turn matters more.
        void VoiceAudio.duck()
          .catch(() => {})
          .finally(speak);
      } else {
        speak();
      }
    },
    [on, voice?.identifier, finished],
  );

  // Turned off, or leaving the walk: stop mid-word. A stop may not
  // report every utterance still queued, so the count starts again here.
  const silence = useCallback(() => {
    speaking.current = 0;
    void Speech.stop();
    void VoiceAudio?.unduck().catch(() => {});
  }, []);
  useEffect(() => {
    if (!on) silence();
  }, [on, silence]);
  useEffect(() => silence, [silence]);

  const toggle = useCallback(
    () => setChoice({ on: !on, headphones }),
    [on, headphones],
  );

  return { on, available, toggle, say };
}

export type Voice = ReturnType<typeof useVoice>;
