import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyDemoParam,
  DEMO_STORAGE_KEY,
  demoParam,
  isDemoMode,
  resetDemoModeCache,
  setDemoMode,
  subscribeDemoMode,
  toggleDemoMode,
} from "./mode";

function fakeStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
    key: () => null,
    get length() {
      return items.size;
    },
  } as Storage;
}

beforeEach(() => {
  vi.stubGlobal("localStorage", fakeStorage());
  resetDemoModeCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetDemoModeCache();
});

describe("demo mode", () => {
  it("is off to begin with", () => {
    expect(isDemoMode()).toBe(false);
  });

  it("stays on, on this device, until turned off", () => {
    setDemoMode(true);
    expect(localStorage.getItem(DEMO_STORAGE_KEY)).toBe("1");
    // A new visit reads it back.
    resetDemoModeCache();
    expect(isDemoMode()).toBe(true);

    setDemoMode(false);
    expect(localStorage.getItem(DEMO_STORAGE_KEY)).toBeNull();
    resetDemoModeCache();
    expect(isDemoMode()).toBe(false);
  });

  it("toggles, and tells whoever listens", () => {
    const listener = vi.fn();
    const stop = subscribeDemoMode(listener);
    toggleDemoMode();
    expect(isDemoMode()).toBe(true);
    toggleDemoMode();
    expect(isDemoMode()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    // Setting it to what it already is says nothing.
    setDemoMode(false);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    toggleDemoMode();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("works without storage, for this visit", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    resetDemoModeCache();
    expect(isDemoMode()).toBe(false);
    setDemoMode(true);
    expect(isDemoMode()).toBe(true);
  });
});

describe("demoParam", () => {
  it("reads ?demo=1 and ?demo=0", () => {
    expect(demoParam("?demo=1")).toBe(true);
    expect(demoParam("?demo")).toBe(true);
    expect(demoParam("?demo=on")).toBe(true);
    expect(demoParam("?demo=0")).toBe(false);
    expect(demoParam("?demo=off")).toBe(false);
    expect(demoParam("?demo=maybe")).toBeNull();
    expect(demoParam("?q=bezalel")).toBeNull();
    expect(demoParam("")).toBeNull();
  });
});

describe("applyDemoParam", () => {
  function page(search: string) {
    const replaceState = vi.fn();
    const location = {
      pathname: "/route",
      search,
      hash: "#top",
    } as Location;
    const history = { state: { a: 1 }, replaceState } as unknown as History;
    return { location, history, replaceState };
  }

  it("turns demo mode on and takes ?demo out of the address", () => {
    const { location, history, replaceState } = page("?demo=1&to=1,2");
    applyDemoParam(location, history);
    expect(isDemoMode()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(
      { a: 1 },
      "",
      "/route?to=1%2C2#top",
    );
  });

  it("turns it off with ?demo=0", () => {
    setDemoMode(true);
    const { location, history, replaceState } = page("?demo=0");
    applyDemoParam(location, history);
    expect(isDemoMode()).toBe(false);
    expect(replaceState).toHaveBeenCalledWith({ a: 1 }, "", "/route#top");
  });

  it("leaves the address alone without ?demo", () => {
    const { location, history, replaceState } = page("?to=1,2");
    applyDemoParam(location, history);
    expect(isDemoMode()).toBe(false);
    expect(replaceState).not.toHaveBeenCalled();
  });
});
