import type { WeatherMood } from "./schemas/weather";

/*
 * WeatherKit's weather now, as one word for home's greeting. Shared by the
 * server (WeatherKit's REST API, server/lib/weather/weatherkit.ts) and the
 * iPhone (WeatherKit on the device, mobile/modules/weather).
 */

/** What WeatherKit says about now: the fields this app reads. */
export type CurrentWeather = {
  /** As the REST API spells it: "MostlyCloudy". */
  conditionCode: string;
  /** °C. */
  temperature: number;
  /** How strong the sun is now: WeatherKit's UV index, 0 at night. */
  uvIndex?: number;
  /** How much of the sky is cloud, 0 to 1: WeatherKit's cloud cover. */
  cloudCover?: number;
};

/** Hot from 30 °C, cold up to 12 °C: as it feels for a walk in Israel. */
const HOT = 30;
const COLD = 12;

const WET =
  /Rain|Drizzle|Shower|Thunder|Storm|Hail|Sleet|Snow|Flurries|Wintry|Blizzard|Hurricane/;
const GREY = /^(MostlyCloudy|Cloudy|Foggy|Haze|Smoky|BlowingDust)$/;

/** One word for how it is outside, for the greeting. */
export function moodOf({
  conditionCode,
  temperature,
}: CurrentWeather): WeatherMood {
  if (WET.test(conditionCode)) return "rain";
  if (conditionCode === "Hot" || temperature >= HOT) return "hot";
  if (conditionCode === "Frigid" || temperature <= COLD) return "cold";
  if (GREY.test(conditionCode)) return "cloudy";
  return "clear";
}
