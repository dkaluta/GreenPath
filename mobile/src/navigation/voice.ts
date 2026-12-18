import type { Step } from "@client/features/routes/directions";
import type { Lang } from "@client/lib/i18n/languages";

/*
 * Spoken guidance while walking, without React Native: which voice speaks,
 * when it is on, and what it says. useVoice.ts runs it with expo-speech and
 * modules/voice-audio; these rules are plain so they can be tested.
 *
 * It says two things only: each turn as the person nears it, and a tree to
 * check just ahead. Nothing else (no departure, arrival, distance left or
 * leaving the route); the screen and the haptics cover those.
 */

/** A turn is spoken this far before it, in metres: about 30 s of walking. */
export const ANNOUNCE_M = 40;

/** Closer than this, the turn is said without a distance: it is here. */
export const NOW_M = 15;

/** What expo-speech's getAvailableVoicesAsync gives, as far as we read it. */
export type VoiceInfo = {
  identifier: string;
  name: string;
  quality: "Default" | "Enhanced" | string;
  language: string;
};

/** The two-letter language of a BCP 47 tag, with Android's old "iw" for Hebrew. */
function languageOf(tag: string) {
  const language = tag.toLowerCase().split(/[-_]/)[0];
  return language === "iw" ? "he" : language;
}

/** The region of a BCP 47 tag, "IL" from "he-IL", or "". */
function regionOf(tag: string) {
  const region = tag.split(/[-_]/)[1] ?? "";
  return /^[a-z]{2}$/i.test(region) ? region.toUpperCase() : "";
}

/**
 * The voice to speak `lang` in: an Enhanced one where the phone has one,
 * then one of the person's own region (en-GB for someone in Britain), then
 * one on the device rather than over the network (Android names those
 * "…-network"). Null when the phone lists no voice for the language.
 */
export function pickVoice(
  voices: readonly VoiceInfo[],
  lang: Lang,
  locales: readonly string[] = [],
): VoiceInfo | null {
  const regions = locales
    .filter((tag) => languageOf(tag) === lang)
    .map(regionOf)
    .filter(Boolean);
  const score = (voice: VoiceInfo) =>
    (voice.quality === "Enhanced" ? 4 : 0) +
    (regions.includes(regionOf(voice.language)) ? 2 : 0) +
    (/network/i.test(voice.identifier) ? 0 : 1);
  let best: VoiceInfo | null = null;
  for (const voice of voices) {
    if (languageOf(voice.language) !== lang) continue;
    if (!best || score(voice) > score(best)) best = voice;
  }
  return best;
}

/**
 * Can the phone speak `lang` at all? An empty list means it has not said
 * (Android before its engine starts), so we try; a list with none of the
 * language means it cannot, and the switch is not shown.
 */
export function canSpeak(voices: readonly VoiceInfo[] | null, lang: Lang) {
  if (!voices || voices.length === 0) return true;
  return voices.some((voice) => languageOf(voice.language) === lang);
}

/** The walk screen's switch, in the map controls. */
export type VoiceSwitch = { on: boolean; onToggle: () => void };

/** The person's own choice, and the audio route it was made on. */
export type VoiceChoice = { on: boolean; headphones: boolean } | null;

/**
 * Is spoken guidance on? By itself, on when the sound goes to earbuds or
 * headphones and off on the phone's speaker. The switch on the walk screen
 * overrides that until the sound moves: taking the earbuds out, or putting
 * them in, starts again from the default.
 */
export function voiceOn(headphones: boolean, choice: VoiceChoice) {
  return choice && choice.headphones === headphones ? choice.on : headphones;
}

/**
 * The choice to keep when the sound is on `headphones` now: none, once the
 * sound has moved since it was made, so that it never comes back.
 */
export function keepChoice(choice: VoiceChoice, headphones: boolean) {
  return choice && choice.headphones !== headphones ? null : choice;
}

/** What one turn says, in the app's language. */
export type TurnWords = {
  /** "בעוד {distance}, {step}" */
  template: string;
  /** "40 מטרים": said in full, not "40 מ׳". */
  distance: (m: number) => string;
  /** "פנו שמאלה" */
  step: (step: Step) => string;
};

/**
 * The words for the step ahead, once: when it is a turn ANNOUNCE_M or
 * closer, and `said` (the index of the last step spoken) is not this one.
 * Null when there is nothing new to say.
 */
export function turnToSay(
  current: number,
  step: Step,
  toStep: number,
  said: number | null,
  words: TurnWords,
): string | null {
  if (step.kind !== "turn" || toStep > ANNOUNCE_M || said === current)
    return null;
  if (toStep < NOW_M) return words.step(step);
  return words.template
    .replace("{distance}", words.distance(Math.round(toStep / 10) * 10))
    .replace("{step}", words.step(step));
}

/** "עץ לאימות, מימינכם, 30 מטרים": the prompt for a tree just ahead. */
export function treeToSay(
  template: string,
  side: string,
  distance: string,
): string {
  return template.replace("{where}", side.replace("{distance}", distance));
}
