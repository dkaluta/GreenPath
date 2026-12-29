import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Spinner } from "../../components";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { findNearby, type NearbyTarget } from "./nearby";
import { speciesName } from "./species";
import styles from "./TreeSheet.module.css";

type Problem = "denied" | "unavailable" | "none" | "failed";

const locate = () =>
  new Promise<{ lat: number; lng: number }>((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject("unavailable" satisfies Problem);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (error) =>
        reject(
          (error.code === error.PERMISSION_DENIED
            ? "denied"
            : "unavailable") satisfies Problem,
        ),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
    );
  });

/**
 * "נווט לעץ זה בסביבה": asks where the person is, finds the nearest such
 * tree and opens the ways to walk to it. Says so when there is none, or
 * when their location is not to be had.
 */
export function NearbyButton({
  target,
  className,
}: {
  target: NearbyTarget;
  className: string;
}) {
  const navigate = useNavigate();
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // Gone from the screen while looking: it must not take them to a route.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const go = async () => {
    setLooking(true);
    setProblem(null);
    try {
      const tree = await findNearby(await locate(), target);
      if (!here.current) return;
      if (tree) {
        const name =
          (LANG === "he" ? tree.species_he : null) ??
          (speciesName(tree.species_en ?? tree.genus) || t.notes.aTree);
        navigate(
          `/route?to=${tree.lat.toFixed(6)},${tree.lng.toFixed(6)}&name=${encodeURIComponent(name)}`,
        );
        return;
      }
      setProblem("none");
    } catch (error) {
      if (!here.current) return;
      setProblem(
        error === "denied" || error === "unavailable" ? error : "failed",
      );
    }
    setLooking(false);
  };

  return (
    <>
      {problem ? (
        <p role="alert" className={styles.problem}>
          {t.collection.nearby[problem]}
        </p>
      ) : null}
      <button
        type="button"
        className={className}
        disabled={looking}
        aria-busy={looking}
        onClick={() => void go()}
      >
        {looking ? <Spinner size="sm" /> : null}
        {looking ? t.collection.nearby.looking : t.collection.nearby.go}
      </button>
    </>
  );
}
