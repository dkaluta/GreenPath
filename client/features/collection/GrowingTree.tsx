import { useEffect, useRef, useState } from "react";
import { useMediaQuery } from "../../lib/useMediaQuery";
import { cornersAt, soilGrain, type TreeMesh } from "./turningTree";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** Each stage's 3D model, loaded only when that stage is shown. */
const STAGES: Record<number, () => Promise<{ default: TreeMesh }>> = {
  1: () => import("./growth/stage-1.json"),
  2: () => import("./growth/stage-2.json"),
  3: () => import("./growth/stage-3.json"),
  4: () => import("./growth/stage-4.json"),
  5: () => import("./growth/stage-5.json"),
};

/**
 * The tree of a stage of growth turning on its trunk, in the text colour with
 * a soil grain on it (in the Figma's full flow, 1762:27980, "עץ תלת ממד"): the
 * designers' 3D model, drawn anew for each frame (turningTree.ts), so it is
 * sharp at any size and a small fraction of a video's weight. A plain canvas:
 * one flat colour needs no WebGL. Under reduced motion it stands still.
 */
export function GrowingTree({
  level,
  className,
}: {
  /** 1 to 5, the rank's level. */
  level: number;
  className?: string;
}) {
  const [mesh, setMesh] = useState<TreeMesh | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useMediaQuery(REDUCED_MOTION);

  useEffect(() => {
    let gone = false;
    STAGES[level]?.()
      .then((stage) => {
        if (!gone) setMesh(stage.default);
      })
      // Without it the ring and the words still say it all.
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [level]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!mesh || !element || !context) return;
    const color = getComputedStyle(element).color;
    let grain: HTMLCanvasElement | null = null;
    let corners: Float32Array<ArrayBuffer> | undefined;

    const draw = (seconds: number) => {
      const side = Math.round(
        element.clientWidth * Math.min(window.devicePixelRatio || 1, 2),
      );
      if (!side) return;
      if (element.width !== side || !grain) {
        element.width = element.height = side;
        grain = grainPicture(side);
      }
      corners = cornersAt(mesh, seconds, side, corners);
      context.clearRect(0, 0, side, side);
      context.fillStyle = color;
      context.fill(outline(mesh.f, corners));
      // Printed on the tree and nowhere else.
      context.globalCompositeOperation = "source-atop";
      context.drawImage(grain, 0, 0);
      context.globalCompositeOperation = "source-over";
    };

    if (still) {
      draw(0);
      return;
    }
    let request = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      draw((now - start) / 1000);
      request = requestAnimationFrame(step);
    };
    request = requestAnimationFrame(step);
    return () => cancelAnimationFrame(request);
  }, [mesh, still]);

  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}

/** Every triangle as one shape, so no seam shows between them. */
function outline(triangles: number[], at: Float32Array) {
  const path = new Path2D();
  for (let i = 0; i < triangles.length; i += 3) {
    const a = triangles[i]! * 2;
    let b = triangles[i + 1]! * 2;
    let c = triangles[i + 2]! * 2;
    // All wound one way, or a front and a back one would cancel out.
    const area =
      (at[b]! - at[a]!) * (at[c + 1]! - at[a + 1]!) -
      (at[b + 1]! - at[a + 1]!) * (at[c]! - at[a]!);
    if (area < 0) [b, c] = [c, b];
    path.moveTo(at[a]!, at[a + 1]!);
    path.lineTo(at[b]!, at[b + 1]!);
    path.lineTo(at[c]!, at[c + 1]!);
    path.closePath();
  }
  return path;
}

function grainPicture(side: number) {
  const picture = document.createElement("canvas");
  picture.width = picture.height = side;
  picture
    .getContext("2d")
    ?.putImageData(new ImageData(soilGrain(side), side, side), 0, 0);
  return picture;
}
