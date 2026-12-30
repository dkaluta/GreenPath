import { useEffect, useMemo, useState } from "react";
import {
  liveShadowTime,
  shadowStrength,
  treeShadowAt,
  type ShadowWeather,
} from "./shadows";

/** The trees' shadows as they are now: where, and how dark. */
export type TreeShadow = {
  /** Metres [east, north] from each crown; null with no sun. */
  offset: [number, number] | null;
  /** 0 to 1: clouds fade them (shadowStrength). */
  strength: number;
};

/**
 * The street trees' shadows, following the real sun in five-minute steps
 * and the weather: none at night or in rain. The shadows of trees only;
 * buildings cast none on the map. The web's map and the phone's both use
 * it, so there is no browser code here.
 */
export function useTreeShadow(weather: ShadowWeather): TreeShadow {
  const [time, setTime] = useState(() => liveShadowTime().valueOf());
  useEffect(() => {
    const timer = setInterval(
      () => setTime(liveShadowTime().valueOf()),
      60_000,
    );
    return () => clearInterval(timer);
  }, []);
  const strength = shadowStrength(weather);
  return useMemo(
    () => ({ offset: treeShadowAt(new Date(time)), strength }),
    [time, strength],
  );
}
