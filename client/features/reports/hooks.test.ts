import { afterEach, describe, expect, it, vi } from "vitest";
import { currentPosition } from "./hooks";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("currentPosition", () => {
  it("gives up when the browser never answers", async () => {
    vi.useFakeTimers();
    // A permission prompt nobody answers: no success, no error, ever.
    vi.stubGlobal("navigator", { geolocation: { getCurrentPosition() {} } });
    const found = currentPosition(3000);
    await vi.advanceTimersByTimeAsync(3000);
    await expect(found).resolves.toBeNull();
  });

  it("gives the position when the browser answers", async () => {
    vi.stubGlobal("navigator", {
      geolocation: {
        getCurrentPosition(ok: PositionCallback) {
          ok({ coords: { latitude: 31.77, longitude: 35.21 } } as never);
        },
      },
    });
    await expect(currentPosition()).resolves.toEqual({
      lat: 31.77,
      lng: 35.21,
    });
  });
});
