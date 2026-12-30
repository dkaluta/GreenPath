# Weather in the greeting

Home's greeting changes with the hour and the weather. Each language has its own
lists of hellos in `client/lib/i18n/strings.ts` (`home.greetings`,
`home.greetingsNamed`), written for that language and not translated from
another. One is picked per visit from:

- the ones for any time;
- the ones for the time of day: morning, evening, night;
- by day, the ones for the weather: hot, rain, cold.

The line under it (`home.greetingLines`) goes by the sun and the weather:

- **Night** once the sun is down where the person is (mid-Israel on the web), by
  the sun's height from `shared/sun.ts`, not at a set hour.
- **The weather's line** for hot, rain, cloudy and cold.
- **In clear weather,** "the sun is strong" only while it is: a UV index of 3 or
  more. Without a UV index, while the sun is 35° or more above the horizon,
  about where a clear sky reaches 3. Otherwise a milder line (`mild`).

The picking is in `client/lib/i18n/greetings.ts`, shared by the web and the
phone.

## Where the weather comes from

`GET /api/weather` (`server/routes/weather.ts`) answers `{ mood, uv, clouds }`:
`mood` is one of `hot`, `rain`, `cloudy`, `cold`, `clear`, or `null`; `uv` is
WeatherKit's UV index now, and `clouds` its cloud cover (0 to 1), each or
`null`.

- **Where:** Cloudflare's guess from the IP address, as `/api/where` reads it.
  The apps send no location.
- **Privacy:** the point is rounded to a tenth of a degree (about 10 km) before
  Apple is asked, so Apple gets a district, not a person.
- **Caching:** an answer is kept 15 minutes for everyone in the same district.
- **Source:** Apple's WeatherKit REST API (`server/lib/weather/weatherkit.ts`),
  its current weather. Rain or storms are `rain`; otherwise from 30 °C `hot`, up
  to 12 °C `cold`; mostly cloudy, fog or haze `cloudy`; the rest `clear`.

Without the secrets below, or when there is no guess or no answer, `mood` is
`null` and the greeting goes by the hour and the sun alone.

## On the iPhone

The iPhone asks WeatherKit itself (`mobile/modules/weather`, a small native
module, used by `mobile/src/lib/weather.ts`), for where the phone is: exactly
once the person has allowed their location, else where their IP address roughly
is. The point is rounded to a tenth of a degree, so moving around asks nothing
new. If the build has no WeatherKit, there is no point, or WeatherKit does not
answer, it asks `/api/weather` instead.

This needs WeatherKit ticked on the App ID `il.org.greenpath.app` (App Services)
and the `com.apple.developer.weatherkit` entitlement, which `mobile/app.json`
asks for; the next build's provisioning profiles carry it. Apple can take about
30 minutes to start answering after it is ticked.

The map credits (in the settings) name Apple Weather and link to its data
sources.

## Set up WeatherKit for the server

Needs the Apple Developer account (WeatherKit's REST API comes with the
membership, up to 500,000 calls a month).

1. In Certificates, Identifiers & Profiles › Identifiers, add a **Services ID**,
   e.g. `il.org.greenpath.weatherkit-gateway`.
2. In Keys, add a key with **WeatherKit** ticked. Download its `.p8` file (only
   once) and note its Key ID.
3. Set four Worker secrets, and the same lines in `.env` to try it locally:

   ```bash
   npx wrangler secret put WEATHERKIT_KEY < AuthKey_XXXXXXXXXX.p8
   ```

   ```bash
   npx wrangler secret put WEATHERKIT_KEY_ID
   ```

   ```bash
   npx wrangler secret put WEATHERKIT_TEAM_ID
   ```

   ```bash
   npx wrangler secret put WEATHERKIT_SERVICE_ID
   ```

Locally there is no IP guess, so `/api/weather` answers `null` there.

## Attribution

Apple asks apps that show WeatherKit data to show the Apple Weather mark and a
link to its data sources (https://weatherkit.apple.com/legal-attribution.html).
The greeting shows no forecast, only words chosen by it. The settings' map
credits show the mark: on the web the image from WeatherKit's attribution
(https://weatherkit.apple.com/attribution/<lang>, in the app's language); on the
iPhone WeatherKit's own (`WeatherService.attribution`, its
`combinedMarkLightURL` and `legalPageURL`, from `modules/weather`), in a sheet
the settings menu opens (`mobile/src/app/credits.tsx`), since a native menu
shows no images; and on Android, whose menu shows words only, "Apple Weather",
in English in every language, as WeatherKit's attribution names the service
(`serviceName`) (`client/features/map/credits.ts`). Where the mark's image does
not load, the same words stand in its place, with the same link.

What the app shows is worked out from the weather (the greeting's words, the
shadows' strength), so it is a "value-added service" in Apple's terms: the
weather is credited to Weather, along with a notice that the data from Apple has
been modified. The notice sits under the credits in every settings screen
(`map.weatherModified`: "נתוני מזג האוויר של Apple עובדו ושונו.").

## Shadows on the map

The trees' shadows on the map follow the weather too
(`client/features/map/shadows.ts`, `shadowStrength`): full in clear sun, fading
as the cloud cover grows to a fifth of their darkness under a full overcast, and
none in rain. Unknown weather draws them full; printed maps always do. On every
map the shadows are the real sun's now, to five minutes
(`client/features/map/useTreeShadow.ts`), and there are none at night. Only
trees cast them: buildings do not.
