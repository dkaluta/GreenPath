import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";

/*
 * Location while walking, also when the phone is locked or in a pocket, so
 * turn-by-turn and the Live Activity keep up. iOS delivers these fixes to
 * a background task (UIBackgroundModes: location, with the blue location
 * indicator showing), which hands them to whoever listens. It only ever
 * starts from the navigation screen, in the foreground, so the "while
 * using the app" permission is enough.
 *
 * The task has to be defined when the app starts: src/app/_layout.tsx
 * imports this file.
 */

const TASK = "greenpath-walk-location";

type Listener = (location: Location.LocationObject) => void;
const listeners = new Set<Listener>();

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
  TASK,
  async ({ data, error }) => {
    if (error || !data) return;
    for (const location of data.locations) {
      for (const listener of listeners) listener(location);
    }
  },
);

/** Starts the walk's location updates; the returned function stops them. */
export async function startWalkUpdates(listener: Listener) {
  listeners.add(listener);
  if (!(await Location.hasStartedLocationUpdatesAsync(TASK))) {
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 3,
      activityType: Location.ActivityType.Fitness,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
    });
  }
  return async () => {
    listeners.delete(listener);
    if (
      listeners.size === 0 &&
      (await Location.hasStartedLocationUpdatesAsync(TASK))
    ) {
      await Location.stopLocationUpdatesAsync(TASK);
    }
  };
}
