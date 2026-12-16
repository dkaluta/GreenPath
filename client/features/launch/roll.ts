/*
 * The launch's crown, as the Figma's animation (Ready for dev, 1058:668)
 * moves it: it rolls in along the line its foot stands on, a polygon
 * tipping over one corner after another, so it rises and drops as it goes;
 * it slows into its outline, tips a little past it and settles back.
 *
 * The roll is worked out from the crown's own outline, so the turn and the
 * hops follow from the distance: measured against the Figma's video, the
 * centre is within a few pixels of it at each frame.
 *
 * Shared by the web (LaunchIntro.tsx) and the phone
 * (mobile/src/components/LaunchIntro.tsx).
 */

/** splash-crown.svg's outline, in its 89 × 89 box. */
const CROWN: readonly (readonly [number, number])[] = [
  [0, 39.5],
  [22.5, 12.5],
  [57, 0],
  [80.5, 37],
  [89, 69.5],
  [64, 88.5],
  [2.5, 85],
];
const BOX = 89;

/** The roll's timing: the Figma video's, fitted. */
export const ROLL = {
  /** The outline waits empty this long. */
  delayMs: 450,
  /** Rolling in, to its place. */
  inMs: 1900,
  /** Tipping past it, and back. */
  tipMs: 140,
  backMs: 160,
  /** How far past it tips, in degrees. */
  tipDeg: 6,
} as const;

/** All of it, from the start of the roll to rest. */
export const ROLL_MS = ROLL.inMs + ROLL.tipMs + ROLL.backMs;

/** The rolling in's easing: a CSS cubic-bezier, fitted to the video. */
const EASE_IN: readonly [number, number, number, number] = [0.25, 0.25, 0.5, 1];

type Pose = { angle: number; x: number; y: number };

/**
 * The crown's poses rolling from its place, one a degree: turned by
 * `angle` degrees (clockwise positive; 0 is the logo), its box moved by
 * x and y, in boxes. Negative angles roll it back to the start side.
 */
function rollFromRest(degrees: number, direction: 1 | -1): Pose[] {
  const step = (0.1 * Math.PI) / 180;
  let points = CROWN.map(([x, y]) => [x, y] as [number, number]);
  let centre: [number, number] = [BOX / 2, BOX / 2];
  const ground = Math.max(...CROWN.map(([, y]) => y));
  const poses: Pose[] = [{ angle: 0, x: 0, y: 0 }];
  const turn = (p: [number, number], o: [number, number], a: number) => {
    const dx = p[0] - o[0];
    const dy = p[1] - o[1];
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [o[0] + dx * c - dy * s, o[1] + dx * s + dy * c] as [number, number];
  };
  const tenths = Math.round(degrees * 10);
  for (let i = 1; i <= tenths; i++) {
    // It turns on its lowest corner; of two level ones, the one ahead.
    let pivot = points[0];
    for (const p of points) {
      const lower = p[1] - pivot[1];
      if (
        lower > 1e-9 ||
        (lower > -1e-9 && p[0] * direction > pivot[0] * direction)
      )
        pivot = p;
    }
    const o = pivot;
    points = points.map((p) => turn(p, o, step * direction));
    centre = turn(centre, o, step * direction);
    // No sinking into the ground between steps.
    const sunk = Math.max(...points.map(([, y]) => y)) - ground;
    if (sunk > 0) {
      points = points.map(([x, y]) => [x, y - sunk] as [number, number]);
      centre = [centre[0], centre[1] - sunk];
    }
    if (i % 10 === 0)
      poses.push({
        angle: (i / 10) * direction,
        x: (centre[0] - BOX / 2) / BOX,
        y: (centre[1] - BOX / 2) / BOX,
      });
  }
  return poses;
}

/** A CSS cubic-bezier at x (0 to 1). */
function cubicBezier(
  [x1, y1, x2, y2]: readonly [number, number, number, number],
  x: number,
) {
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 30; i++) {
    t = (lo + hi) / 2;
    const bx = 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3;
    if (bx < x) lo = t;
    else hi = t;
  }
  return 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
}

export type RollFrames = {
  /** Time, 0 to 1 over ROLL_MS. */
  t: number[];
  /** The box's offset from its place, in boxes. */
  x: number[];
  y: number[];
  /** Its turn, in degrees, clockwise positive. */
  rotate: number[];
};

/**
 * The roll, frame by frame, for a crown that starts `distance` boxes away
 * on the left (`fromLeft`) or the right, its box's middle to its place.
 * For keyframes on the web and interpolation on the phone.
 */
export function rollFrames(distance: number, fromLeft: boolean): RollFrames {
  // Enough turns to start off the screen however wide it is (a desktop's
  // too): a turn carries it a little over two and a half boxes.
  const back = rollFromRest(360 * Math.ceil(distance / 2.5 + 1), -1);
  // The first pose far enough out; rolling right from the left is clockwise.
  const start =
    back.find((pose) => -pose.x >= distance) ?? back[back.length - 1];
  const ahead = rollFromRest(ROLL.tipDeg + 1, 1);
  const at = (angle: number): Pose => {
    const poses = angle < 0 ? back : ahead;
    const exact = Math.abs(angle);
    const i = Math.min(Math.floor(exact), poses.length - 2);
    const f = exact - i;
    const a = poses[i];
    const b = poses[i + 1];
    return {
      angle,
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
    };
  };

  const frames: RollFrames = { t: [], x: [], y: [], rotate: [] };
  const STEPS = 90;
  for (let k = 0; k <= STEPS; k++) {
    const ms = (k / STEPS) * ROLL_MS;
    let angle: number;
    if (ms <= ROLL.inMs) {
      angle = start.angle * (1 - cubicBezier(EASE_IN, ms / ROLL.inMs));
    } else if (ms <= ROLL.inMs + ROLL.tipMs) {
      const u = (ms - ROLL.inMs) / ROLL.tipMs;
      angle = ROLL.tipDeg * Math.sin((u * Math.PI) / 2);
    } else {
      const u = (ms - ROLL.inMs - ROLL.tipMs) / ROLL.backMs;
      angle = ROLL.tipDeg * (1 - (1 - Math.cos(u * Math.PI)) / 2);
    }
    const pose = at(angle);
    const mirror = fromLeft ? 1 : -1;
    frames.t.push(k / STEPS);
    frames.x.push(pose.x * mirror);
    frames.y.push(pose.y);
    frames.rotate.push(pose.angle * mirror);
  }
  return frames;
}
