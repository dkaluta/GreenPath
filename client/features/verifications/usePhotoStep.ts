import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";

/**
 * Makes "back" from a photo just taken open the camera again, whichever back
 * it is: the screen's button, the browser's, or a swipe. Taking the photo
 * adds a step to the tab's history on the same address; going back from it
 * calls `onBack`, where the screen drops the photo and shows the camera.
 *
 * `taken()` as the photo is taken, `back()` from the screen's own buttons,
 * and `leave(to)` to leave the photo for good without the camera staying
 * behind it in the history.
 */
export function usePhotoStep(onBack: () => void) {
  const navigate = useNavigate();
  const location = useLocation();
  const on = Boolean((location.state as { photo?: boolean } | null)?.photo);
  const was = useRef(false);
  const leaving = useRef<string | null>(null);
  const latest = useRef(onBack);
  useLayoutEffect(() => {
    latest.current = onBack;
  });

  useEffect(() => {
    if (on) {
      was.current = true;
      return;
    }
    if (!was.current) return;
    was.current = false;
    if (leaving.current) navigate(leaving.current, { replace: true });
    else latest.current();
  }, [on, navigate]);

  return {
    taken() {
      if (on) return;
      navigate(location.pathname + location.search, {
        state: { ...(location.state as object | null), photo: true },
      });
    },
    back() {
      if (on) navigate(-1);
      else onBack();
    },
    leave(to: string) {
      if (!on) {
        navigate(to, { replace: true });
        return;
      }
      leaving.current = to;
      navigate(-1);
    },
  };
}
