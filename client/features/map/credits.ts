import type { Lang } from "../../lib/i18n/languages";

/*
 * The map's credits: the map data and tiles, the tree data and the
 * weather. They are not on the map itself, apart from "© OpenStreetMap"
 * (its licence asks for it there); the settings list them (the web's
 * SettingsPage, the phone's settings menu). Names, so the same in every
 * language. No browser code, so the phone app uses it too.
 */

export type Credit = {
  name: string;
  url: string;
  /**
   * The provider's own mark, to show in place of the name where an image
   * can go: Apple's "Apple Weather" attribution, which draws Apple's logo.
   */
  logo?: { src: string; srcSet: string; height: number };
};

/*
 * WeatherKit's attribution (https://weatherkit.apple.com/attribution/<lang>,
 * the same as WeatherService.attribution on the iPhone): the mark for light
 * backgrounds, in the app's language, at 1x, 2x and 3x. Apple asks for it,
 * with the link to its legal page, wherever the weather is credited.
 */
const WEATHERKIT = "https://weatherkit.apple.com";
const MARK_VERSION = "090122";

function appleWeatherMark(lang: Lang): Credit["logo"] {
  const at = (scale: number) =>
    `${WEATHERKIT}/assets/branding/${lang}/Apple_Weather_blk_${lang}_${scale}X_${MARK_VERSION}.png`;
  return {
    src: at(1),
    srcSet: `${at(1)} 1x, ${at(2)} 2x, ${at(3)} 3x`,
    // Apple's 1x mark is 14px tall (and 59 to 77 wide, by language).
    height: 14,
  };
}

/** What Apple's mark says after its logo, in each language. */
const WEATHER_NAMES: Record<Lang, string> = {
  he: "מזג אוויר",
  ar: "الطقس",
  en: "Weather",
};

/** Apple's logo as a character: only Apple's own fonts draw it. */
const APPLE_LOGO = "\uF8FF";

/**
 * "OpenStreetMap / OpenFreeMap / יע״ד / Apple מזג אוויר", each a link.
 * The weather is Apple's attribution mark where an image can be shown.
 * Where only words can (the phones' menus, the image's alternative text),
 * it is the mark's own words: Apple's logo and the name on the iPhone
 * (`appleLogo`), "Apple" and the name elsewhere.
 */
export function mapCredits(lang: Lang, { appleLogo = false } = {}): Credit[] {
  const weather = `${appleLogo ? APPLE_LOGO : "Apple"} ${WEATHER_NAMES[lang]}`;
  return [
    { name: "OpenStreetMap", url: "https://www.openstreetmap.org/copyright" },
    { name: "OpenFreeMap", url: "https://openfreemap.org" },
    { name: "יע״ד", url: "https://app.digital-forest.org.il" },
    {
      name: weather,
      url: `${WEATHERKIT}/legal-attribution.html`,
      logo: appleWeatherMark(lang),
    },
  ];
}
