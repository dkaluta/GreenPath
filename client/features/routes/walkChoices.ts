import { WALK_LIMITS, type LatLng, type WalkUnit } from "@shared/schemas/route";

/*
 * What was chosen in the free walk's box, kept while the app is open: back
 * from the routes, or in the box again later, the length is still theirs.
 * The phone app uses it too, so nothing here imports the web's own modules.
 */

export type WalkChoices = {
  unit: WalkUnit;
  /** The length in each unit, so switching between them loses neither. */
  values: Record<WalkUnit, number>;
  stepFree: boolean;
  /** Where it starts when that is not the person's own location. */
  start: (LatLng & { name: string }) | null;
};

let choices: WalkChoices = {
  unit: "minutes",
  values: {
    minutes: WALK_LIMITS.minutes.initial,
    meters: WALK_LIMITS.meters.initial,
    steps: WALK_LIMITS.steps.initial,
  },
  stepFree: false,
  start: null,
};

export function readWalkChoices(): WalkChoices {
  return choices;
}

export function keepWalkChoices(next: Partial<WalkChoices>) {
  choices = { ...choices, ...next };
}

/** A new walk starts where the person is, wherever the last one did. */
export function forgetWalkStart() {
  keepWalkChoices({ start: null });
}
