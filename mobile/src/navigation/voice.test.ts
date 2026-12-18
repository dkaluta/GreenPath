import { describe, expect, it } from "vitest";
import type { Step } from "@client/features/routes/directions";
import {
  ANNOUNCE_M,
  canSpeak,
  keepChoice,
  pickVoice,
  treeToSay,
  turnToSay,
  voiceOn,
  type VoiceChoice,
  type VoiceInfo,
} from "./voice";

const voice = (
  identifier: string,
  language: string,
  quality = "Default",
): VoiceInfo => ({ identifier, name: identifier, language, quality });

describe("pickVoice", () => {
  const voices = [
    voice("com.apple.voice.compact.he-IL.Carmit", "he-IL"),
    voice("com.apple.voice.enhanced.he-IL.Carmit", "he-IL", "Enhanced"),
    voice("com.apple.voice.compact.ar-001.Maged", "ar-001"),
    voice("com.apple.voice.compact.en-US.Samantha", "en-US"),
    voice("com.apple.voice.compact.en-GB.Daniel", "en-GB"),
  ];

  it("prefers an Enhanced voice", () => {
    expect(pickVoice(voices, "he")?.identifier).toBe(
      "com.apple.voice.enhanced.he-IL.Carmit",
    );
  });

  it("takes the language's only voice, whatever its region", () => {
    expect(pickVoice(voices, "ar")?.identifier).toBe(
      "com.apple.voice.compact.ar-001.Maged",
    );
  });

  it("prefers the person's own region", () => {
    expect(pickVoice(voices, "en", ["en-GB", "he-IL"])?.identifier).toBe(
      "com.apple.voice.compact.en-GB.Daniel",
    );
  });

  it("puts Enhanced before the region", () => {
    const more = [...voices, voice("en-us-x-enhanced", "en-US", "Enhanced")];
    expect(pickVoice(more, "en", ["en-GB"])?.identifier).toBe(
      "en-us-x-enhanced",
    );
  });

  it("reads Android's tags, the old iw for Hebrew too", () => {
    const android = [
      voice("iw-il-x-heb-network", "iw-IL", "Enhanced"),
      voice("iw-il-x-heb-local", "iw-IL", "Enhanced"),
      voice("ar-xa-x-arc-local", "ar_XA"),
    ];
    expect(pickVoice(android, "he")?.identifier).toBe("iw-il-x-heb-local");
    expect(pickVoice(android, "ar")?.identifier).toBe("ar-xa-x-arc-local");
  });

  it("is null when the phone has no voice for the language", () => {
    expect(pickVoice(voices.slice(0, 2), "ar")).toBeNull();
  });
});

describe("canSpeak", () => {
  it("tries when the phone has not listed its voices", () => {
    expect(canSpeak(null, "he")).toBe(true);
    expect(canSpeak([], "he")).toBe(true);
  });

  it("is false only when the list has none of the language", () => {
    expect(canSpeak([voice("a", "en-US")], "he")).toBe(false);
    expect(canSpeak([voice("a", "he-IL")], "he")).toBe(true);
  });
});

describe("voiceOn", () => {
  it("is on with earbuds or headphones and off on the speaker", () => {
    expect(voiceOn(true, null)).toBe(true);
    expect(voiceOn(false, null)).toBe(false);
  });

  it("follows the switch while the sound stays where it was", () => {
    expect(voiceOn(false, { on: true, headphones: false })).toBe(true);
    expect(voiceOn(true, { on: false, headphones: true })).toBe(false);
  });

  it("starts from the default again when the sound moves", () => {
    // Turned off with earbuds in; they come out, then go back in.
    let choice: VoiceChoice = { on: false, headphones: true };
    const route = [true, false, true];
    const heard = route.map((headphones) => {
      choice = keepChoice(choice, headphones);
      return voiceOn(headphones, choice);
    });
    expect(heard).toEqual([false, false, true]);
  });

  it("keeps a choice made on the speaker until earbuds go in", () => {
    const choice = { on: true, headphones: false };
    expect(keepChoice(choice, false)).toBe(choice);
    expect(keepChoice(choice, true)).toBeNull();
  });
});

describe("turnToSay", () => {
  const left: Step = {
    kind: "turn",
    turn: "left",
    at: 3,
    distance_m: 120,
    shade: 0.5,
  };
  const words = {
    template: "In {distance}, {step}",
    distance: (m: number) => `${m} meters`,
    step: () => "Turn left",
  };

  it("says nothing while the turn is far", () => {
    expect(turnToSay(2, left, ANNOUNCE_M + 1, null, words)).toBeNull();
  });

  it("says the turn and how far, rounded to 10 m", () => {
    expect(turnToSay(2, left, 38, null, words)).toBe("In 40 meters, Turn left");
  });

  it("says just the turn when it is here", () => {
    expect(turnToSay(2, left, 6, null, words)).toBe("Turn left");
  });

  it("says each turn once", () => {
    expect(turnToSay(2, left, 30, 2, words)).toBeNull();
    expect(turnToSay(3, left, 30, 2, words)).not.toBeNull();
  });

  it("does not speak the start or the end", () => {
    const arrive: Step = {
      kind: "arrive",
      loop: false,
      at: 9,
      distance_m: 0,
      shade: 0,
    };
    expect(turnToSay(4, arrive, 10, null, words)).toBeNull();
  });
});

describe("treeToSay", () => {
  it("puts the side and the distance into the prompt", () => {
    expect(
      treeToSay(
        "A tree to check, {where}",
        "on your right, {distance}",
        "30 meters",
      ),
    ).toBe("A tree to check, on your right, 30 meters");
  });
});
