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
  /**
   * A licence to show rather than a page to open: the phones show their
   * copy of it (mobile/src/lib/licenses.ts); `url` is the web's copy.
   */
  license?: boolean;
  /** The name spelt out, where there is room (the iPhone's credits sheet). */
  fullName?: string;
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

/** יע״ד, the tree data, spelt out in each language. */
const DIGITAL_FOREST: Record<Lang, string> = {
  he: "יער עירוני דיגיטלי",
  ar: "الغابة الحضرية الرقمية",
  en: "Digital Urban Forest",
};

/**
 * "OpenStreetMap / OpenFreeMap / MapLibre / יע״ד / Apple Weather", each a
 * link (MapLibre's to its licence). The
 * weather is Apple's attribution mark where an image can be shown: the web
 * (this copy of it, in the app's language) and the iPhone (WeatherKit's own,
 * mobile/src/app/credits.tsx). Where only words can (Android's menu, the
 * image's alternative text), it is WeatherKit's own name for the service,
 * "Apple Weather", in English in every language, as its attribution gives
 * it.
 */
export function mapCredits(lang: Lang): Credit[] {
  return [
    { name: "OpenStreetMap", url: "https://www.openstreetmap.org/copyright" },
    { name: "OpenFreeMap", url: "https://openfreemap.org" },
    // The map's engine: its licence asks to be carried with the app.
    { name: "MapLibre", url: "/licenses/maplibre-gl.txt", license: true },
    {
      name: "יע״ד",
      fullName: DIGITAL_FOREST[lang],
      url: "https://app.digital-forest.org.il",
    },
    {
      name: "Apple Weather",
      url: `${WEATHERKIT}/legal-attribution.html`,
      logo: appleWeatherMark(lang),
    },
  ];
}
