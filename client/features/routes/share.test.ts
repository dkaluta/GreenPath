import { describe, expect, it } from "vitest";
import { mayNavigate, shareUrl } from "./share";
import { readStart } from "./startParams";

const BASE = "https://app.greenpath.workers.dev/somewhere?x=1";
const HERE = { lat: 32.0647123, lng: 34.8074987 };
const PARK = { lat: 32.0776, lng: 34.8142 };

describe("mayNavigate", () => {
  it("allows a phone walking from where it is", () => {
    expect(mayNavigate({ phone: true, start: null, fallback: false })).toBe(
      true,
    );
  });

  it("refuses a desktop", () => {
    expect(mayNavigate({ phone: false, start: null, fallback: false })).toBe(
      false,
    );
  });

  it("refuses a start that is not the person's location", () => {
    const start = { ...PARK, name: "פארק" };
    expect(mayNavigate({ phone: true, start, fallback: false })).toBe(false);
  });

  it("refuses the Givatayim fallback start", () => {
    expect(mayNavigate({ phone: true, start: null, fallback: true })).toBe(
      false,
    );
  });
});

describe("shareUrl", () => {
  it("puts the person's location in `from`, rounded", () => {
    const url = new URL(
      shareUrl(BASE, {
        to: PARK,
        name: "פארק גבעתיים",
        start: null,
        origin: HERE,
        hills: "avoid",
        routeId: "d1",
      }),
    );
    expect(url.origin + url.pathname).toBe(
      "https://app.greenpath.workers.dev/route",
    );
    expect(url.searchParams.get("to")).toBe("32.0776,34.8142");
    expect(url.searchParams.get("name")).toBe("פארק גבעתיים");
    expect(url.searchParams.get("from")).toBe("32.06471,34.8075");
    expect(url.searchParams.has("fromName")).toBe(false);
    expect(url.searchParams.has("hills")).toBe(false);
    expect(url.searchParams.get("route")).toBe("d1");
  });

  it("keeps a chosen start with its name", () => {
    const start = { lat: 32.07, lng: 34.81, name: "רחוב כצנלסון 5" };
    const url = new URL(
      shareUrl(BASE, { to: PARK, start, origin: start, hills: "seek" }),
    );
    expect(readStart(url.searchParams)).toEqual(start);
    expect(url.searchParams.get("hills")).toBe("seek");
    expect(url.searchParams.has("route")).toBe(false);
  });

  it("shares a free walk", () => {
    const url = new URL(
      shareUrl(BASE, {
        walk: { unit: "minutes", value: 30 },
        start: null,
        origin: HERE,
        hills: "avoid",
        routeId: "w2",
      }),
    );
    expect(url.searchParams.get("walk")).toBe("minutes:30");
    expect(url.searchParams.has("to")).toBe(false);
    expect(url.searchParams.get("from")).toBe("32.06471,34.8075");
    expect(url.searchParams.get("route")).toBe("w2");
  });
});
