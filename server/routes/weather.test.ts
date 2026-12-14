import { describe, expect, it } from "vitest";
import { roundPoint, weather, weatherKitConfig } from "./weather";

describe("GET /api/weather", () => {
  it("answers no mood without the WeatherKit secrets", async () => {
    const response = await weather.request("/", {}, {});
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ mood: null });
  });

  it("needs all four secrets", () => {
    expect(
      weatherKitConfig({
        WEATHERKIT_KEY: "k",
        WEATHERKIT_KEY_ID: "i",
        WEATHERKIT_TEAM_ID: "t",
      }),
    ).toBeNull();
  });

  it("sends Apple a district, not a person", () => {
    expect(roundPoint({ lat: 32.08537, lng: 34.78168 })).toEqual({
      lat: 32.1,
      lng: 34.8,
    });
  });
});
