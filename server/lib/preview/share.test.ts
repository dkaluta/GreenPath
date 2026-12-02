import { describe, expect, it } from "vitest";
import { previewText, readSharedWalk } from "./share";

const params = (query: string) => new URLSearchParams(query);

describe("readSharedWalk", () => {
  it("reads a destination with the sharer's start and route", () => {
    expect(
      readSharedWalk(
        params(
          "to=31.7828,35.2203&name=%D7%91%D7%A6%D7%9C%D7%90%D7%9C&from=31.7767,35.1975&route=d1",
        ),
      ),
    ).toEqual({
      request: {
        kind: "destination",
        from: { lat: 31.7767, lng: 35.1975 },
        to: { lat: 31.7828, lng: 35.2203 },
      },
      routeId: "d1",
      name: "בצלאל",
    });
  });

  it("reads a free walk", () => {
    expect(
      readSharedWalk(params("walk=minutes:30&from=32.07,34.81"))?.request,
    ).toEqual({
      kind: "free",
      from: { lat: 32.07, lng: 34.81 },
      target: { unit: "minutes", value: 30 },
    });
  });

  it("needs a start to know the routes", () => {
    expect(readSharedWalk(params("to=31.78,35.22"))).toBeNull();
    expect(readSharedWalk(params("from=nonsense&to=31.78,35.22"))).toBeNull();
  });
});

describe("previewText", () => {
  it("names the destination or the walk", () => {
    expect(previewText(params("to=1,2&name=בצלאל")).title).toBe(
      "הליכה בצל אל בצלאל · המסלול הירוק",
    );
    expect(previewText(params("walk=minutes:30")).title).toBe(
      "סיבוב מוצל של 30 דקות · המסלול הירוק",
    );
    expect(previewText(params("")).title).toBe("הליכה בצל · המסלול הירוק");
  });
});
