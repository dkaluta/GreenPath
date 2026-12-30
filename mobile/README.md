# GreenPath for iPhone and Android

The phone app, in React Native with [Expo](https://docs.expo.dev) (SDK 58) and
Expo Router. It talks to the same API as the web app
(`https://app.greenpath.workers.dev`) and uses native UI wherever the platform
has it: the navigation stack and large titles, the tab bar, search bars, sheets,
SF Symbols and system colours. It is always light, as the web is: there is no
dark mode (`userInterfaceStyle: "light"` in `app.json`).

## What it shares with the web app

Nothing is copied. `tsconfig.json` maps two paths into the rest of the repo, and
Metro follows them because this folder is an npm workspace of the root:

- `@shared/*` is `shared/`: the zod schemas and the city list, the same ones the
  Worker validates with.
- `@client/*` is `client/`, for the few web files that have no browser code in
  them: the words (`client/lib/i18n/strings.ts`) and the language rules
  (`client/lib/i18n/languages.ts`). Only import a client file that has no DOM,
  CSS or `import.meta.env` in it, or the phone build breaks.

Every API call is in `src/lib/api.ts`, so when the API changes there is one file
to follow.

## The map

The map is **MapLibre Native** (`@maplibre/maplibre-react-native`), not
`react-native-maps`:

- It draws the web map's own style (`client/features/map/style.ts`), so the
  phone and the browser show the same OpenFreeMap tiles in our palette, light
  and dark, with labels in the app's language. The product rules ask for that
  look ("Maps look like Apple Maps, in our colours"); Apple Maps through
  `react-native-maps` cannot be recoloured, and on Android it would be Google
  Maps, which needs a billed API key.
- The route overlays reuse the web's layers too: `src/map/style.ts` lifts the
  route and marker layers out of the web style and `src/map/MapView.tsx` draws
  them over `<GeoJSONSource>`s, with the web's `MapLine` and `MapMarker` data.
- The location dot is the native one; `src/map/location.ts` asks for permission
  with `expo-location` (the reason is in `locales/*.json`, in each language).

Hermes's own `Intl.NumberFormat` on iOS gets units wrong, so `src/lib/intl.ts`
loads FormatJS's, with Hebrew, Arabic and English data.

## Screens and native UI

- `src/app/(tabs)/`: native tabs (`expo-router/native-tabs`). The map, and
  search as the system search tab (`role="search"`), whose stack has the system
  search bar (`headerSearchBarOptions`).
- `src/app/route.tsx`: the routes on the map, chosen in a system sheet
  (`src/routes/RouteSheet.tsx`, SwiftUI through `@expo/ui`). The sheet has three
  heights, leaves the map usable above it and has its own close button, since
  iOS will not pop a screen under a presented sheet.
- `src/app/walk.tsx`: walk setup, a form sheet laid out as the web's
  (`client/features/routes/WalkSetup.tsx`): the sky tint on the sheet's glass, a
  segmented picker, brown glass keys, the system switch and a brown glass
  button, with the limits in `shared/`.
- System colours, always light (`src/theme/colors.ts`), SF Symbols
  (`expo-symbols`, `@expo/ui`), Liquid Glass buttons over the map
  (`expo-glass-effect`) and haptics (`expo-haptics`) on choices.
- Destination search uses the web's street list and matching
  (`client/features/places/`), on the phone; recent destinations use the web's
  `client/pages/home/recents.ts` over the `localStorage` that `expo-sqlite`
  provides.

## Turn-by-turn

`src/app/navigate.tsx` guides along the chosen route with the web's own rules
(`client/features/routes/`): `directions.ts` turns the route's shape into steps,
`progress.ts` snaps each GPS fix to the line, counts down to the next turn and
tells when the person has left the route, and `navigation.ts` asks for a new
route from where they are. The map follows the person's heading, the phone taps
at each turn (`expo-haptics`) and the screen stays on (`expo-keep-awake`).

Navigation only starts from the person's own location: a route planned from
somewhere else is swapped, on the first fix, for one from here to the same
place, or a loop of the same length.

### Spoken guidance

The walk speaks with the phone's own voices (`expo-speech`: iOS's speech
synthesizer, Android's TextToSpeech), in the app's language, an Enhanced voice
where the phone has one (`src/navigation/voice.ts`, `useVoice.ts`). It says two
things only: each turn, 40 m before it ("בעוד 40 מטרים, פנו שמאלה"), and a tree
to check just ahead ("עץ לאימות, מימינכם, 30 מטרים"). While it speaks, it takes
the place of the taps for those two; the taps come back whenever it is off.

- **On by itself with earbuds or headphones** (wired or Bluetooth), off on the
  phone's speaker, and it follows when they go in or come out. The speaker
  button in the map controls (iOS: the glass capsule; Android: the floating
  toolbar, Figma 1070:159) turns it on or off by hand, until the sound moves
  again. The button is left out where the phone has no voice for the language.
- **Other audio is lowered, not paused**: `modules/voice-audio` (Swift and
  Kotlin) tells where the sound goes, and around each utterance sets iOS's audio
  session to a voice prompt that ducks others (`.playback`, `.voicePrompt`,
  `.duckOthers`), or asks Android for transient focus that lets others duck.
- **While it is off, a tree to check has a sound**, as its prompt appears or,
  with no species known and so no prompt, as it turns yellow: three short ticks
  with the taps, the web's `client/public/sounds/tree.wav`, copied into
  `modules/voice-audio` for each system. It is silent when the phone is, and, on
  iOS, when it is locked.
- With the phone locked it still speaks on iOS: `audio` is in
  `UIBackgroundModes` beside `location`.

`expo-speech` and `modules/voice-audio` are native: build again after pulling
this (`npm run mobile:ios`, `npm run mobile:android`).

While navigating, location keeps coming when the phone is locked
(`src/map/walkUpdates.ts`: the location background mode, with the blue
indicator, started from the screen in the foreground, so "while using the app"
permission is enough), and a **Live Activity** shows the next turn, the distance
to it and the time left on the Lock Screen and in the Dynamic Island
(`src/navigation/WalkActivity.tsx`, `expo-widgets`). Its layout runs in a widget
extension that does not get the app's language, so the words come in its props
and `rtl` orders the banner.

The map screens put a soft blur behind the status bar, fading into the map, as
Apple Maps does (`src/components/StatusBarBlur.tsx`).

To try it in the Simulator, make the simulated location walk the route's points:
`xcrun simctl location booted start --speed=4 lat,lng lat,lng …`.

## The garden, the launch and the drawings

The Figma's "Ready for dev" page (1051:1414) is built in the platform's own
terms: system sheets, Liquid Glass and inset grouped lists, with the Figma's
words, colours and drawings inside them.

- **Launch**: the system launch screen (`expo-splash-screen` in `app.json`) is
  the logo's dashed crown on the yellow; then `src/components/LaunchIntro.tsx`
  flies the brown crown into it beside the app's name, as the Figma's animation
  does, and fades into the map. Home's search sheet waits for it
  (`useLaunched`). Reduce Motion skips the flight.
- **הגינה שלי** (`src/app/collection.tsx`): a tree for every one checked,
  growing sideways, the kinds still to find as dashed outlines, tabs per kind
  with their counts, and a row per tree. The nine kinds and which species belong
  to each are in `client/features/collection/kinds.ts`.
- **Reporting**: the photo just taken shows darkened under the dashed tree while
  it waits for a location; while the report saves, a yellow tree changes from
  kind to kind over it, and settles on the reported tree's kind
  (`src/contribute/VerifiedTree.tsx`).
- **Drawings**: the Figma's SVGs are in `assets/art/src/`;
  `node scripts/app-art.ts` turns them into one-colour PNGs (filled and dashed)
  that the app tints, so the same file serves light and dark, and makes the
  launch screen's two crowns.

## Checking a tree

A tree tapped on the map, or asked about on a walk, opens `src/app/check.tsx`:
the camera, then the web's screens in `src/check/`.

- **Match** (`Match.tsx`): the likely species with its stock photos, beside the
  photo just taken.
- **Thanks** (`Thanks.tsx`, `Score.tsx`): what the check earned, a line at a
  time, and a private note. This is the first place that says whether the tree
  is rare or what it was worth.
- **Level-up** (`LevelUp.tsx`): only when the points reach a new stage. The
  turning trees are GIFs in `assets/growth/`, made by
  `node scripts/growing-tree.ts` from the web's outlines; Reduce Motion shows a
  still one.

A check on a walk goes back to the walk, which keeps guiding underneath. The end
of a walk opens `src/app/summary.tsx`. The rules, the walk kept on the phone and
the words are the web's (`client/features/verifications/`,
`client/features/walks/session.ts`).

What the web has and the phone does not: temporary accounts (a check asks the
person to sign in first), "no tree here" from the camera, a species' marks when
it has no stock photos, the summary's shade rating, and the notes in the garden.

## Reporting a tree

The tree button above "my location" on the home map opens
`src/app/contribute.tsx`, the phone's copy of the web's `/contribute`
(docs/08-tree-contributions.markdown): the live camera, the pin and the יע"ד
trees near it, the details, and "pending verification". The camera is
`expo-camera`'s viewfinder only (`src/contribute/TreeCamera.tsx`): no photo
library or image picker, ever, so every photo is taken there and then, and the
geotag (location, accuracy within 50 m, time) is read at the shutter. The photo
uploads with progress while the person places the pin.

While walking, the app asks about trees on the way
(`src/navigation/treePrompts.ts` and `useTreePrompts.ts`): "עץ בדרך, מימינך, 30
מ׳", in the walk screen and in the Live Activity, with two light taps of the
phone. Tapping the activity opens `greenpath://check?tree=…`, the check of that
tree (see Checking a tree below). On מסלול הגילוי (the free walk's last loop) it
asks at nearly every tree with a species in the data, one prompt every 20 s at
most; on other routes one every five minutes at most. Never within 20 m of a
corner, where the person may be crossing.

What it cannot do yet:

- The API does not say which trees somebody already checked, so the phone asks
  about every named tree within 15 m of the route that it has not reported
  itself (kept in `src/navigation/reported.ts`).
- expo-widgets 58 updates a Live Activity without ActivityKit's
  `AlertConfiguration`, so a prompt cannot light the screen or sound an alert.
  The taps are `expo-haptics`, which iOS only plays while the app is in front:
  with the phone locked, the prompt waits on the Lock Screen, unless spoken
  guidance is on (see Spoken guidance above).

`expo-camera` is a native module: after pulling this, build again
(`npm run mobile:ios`), a Metro reload is not enough.

## Sign-in

The same accounts and passkeys as the web (docs/03-passkeys.markdown), with the
phone's own passkey sheet:

- `src/lib/passkeys.ts` runs Supabase's two-step passkey API
  (`supabase.auth.passkey.startAuthentication` / `verifyAuthentication`, and the
  same for registration) around `react-native-passkeys`, because Supabase's
  one-call `signInWithPasskey()` needs a browser.
- iOS lets the app use the passkeys of Supabase's relying party,
  `greenpath.org.il` (and the older `app.greenpath.workers.dev`), through
  Associated Domains (`webcredentials:` in `app.json`) and the Worker's
  `/.well-known/apple-app-site-association` (`server/routes/appleAppSite.ts`,
  with the team and bundle ID in `shared/app.ts`). A passkey made on the web
  signs in on the phone, and the other way round.
- The sign-up and recovery email links to `/auth/app` (an `applinks:` universal
  link), which opens the app with the session; in a browser it finishes on the
  web, like `/auth/callback`.
- `src/lib/auth.tsx` follows the web's rules: the passkey must belong to the
  email typed, the username is generated by the server, and the email is never
  shown or kept.
- Nobody has to sign up to photograph a tree: the cameras, a report and the
  summary make a temporary account (`useAccount`, `ensureAccount`). The garden's
  account sheet saves it with an email and a passkey, and signing in to another
  account moves everything into that one (docs/12-design-review.markdown,
  Temporary accounts).
- Supabase's public URL and publishable key come from `mobile/.env` (copy
  `.env.example`; they are the root `.env`'s `VITE_SUPABASE_*` values).

Signing uses the Apple team in `app.json` (`ios.appleTeamId`). Passkeys and the
email link only work once the Worker with the association file is deployed,
since Apple fetches it from the site.

## Home and the map controls

Home is laid out like Apple Maps' home (`src/app/index.tsx`): the map full
screen, a search sheet at the bottom (`src/components/HomeSheet.tsx`: the search
bar and the person's button; pulled up, shortcuts and recent destinations), a
round walker for a free walk where Apple Maps has Look Around, and the map
capsule (`src/components/MapControls.tsx`: the settings menu, with the form of
address and the map credits the licences require, over my location). The walker
is at the start side and the capsule at the end side, so both mirror in Hebrew
and Arabic as Apple Maps does. The map itself keeps only a small "©
OpenStreetMap" in its bottom start corner (`src/map/OsmCredit.tsx`).

Choosing a route follows Apple Maps' directions (`src/routes/RouteSheet.tsx`):
time bubbles on each route (`src/routes/callouts.ts` places them where the
routes are furthest apart), where the walk starts and ends, and one card per
route to swipe through, המסלול הירוק first and chosen. Tapping a card shows the
climb, the shade and every turn, from `client/features/routes/directions.ts`.

## iPhone Duo and other window sizes

The app has no fixed screen size: it uses the scene lifecycle, never reads
`UIScreen.main` or the interface orientation, and sizes from the window
(`useWindowDimensions`, safe area insets). On the foldable iPhone Duo it fills
the outer screen closed and the inner one half open or open, without
letterboxing, even with `orientation: "portrait"`.

The status bar there can run down a side, so the safe area is on the left or
right, not the top. `StatusBarBlur` follows whichever edge has the largest
inset, the map adds the side insets to its camera padding, and floating controls
use `sideInsets()` (`src/lib/insets.ts`), which turns the physical insets into
style `left`/`right` under right to left.

## Language and direction

The app speaks the language iOS or Android gives it: the phone's, or the one
picked for GreenPath alone (Settings › GreenPath › Language). Hebrew is the
default. Hebrew and Arabic lay the app out right to left through `I18nManager`
(`src/lib/direction.ts`); in styles, `left` and `right` mean start and end, as
React Native swaps them in right to left.

Titles are inline, not large: in right to left, react-native-screens 4.30 on iOS
27 draws a large title with its letters mirrored.

## Run it

You need Xcode with an iOS Simulator, and CocoaPods. From the repo root:

```bash
npm install
```

```bash
npm run mobile:ios
```

That builds the app (`expo run:ios`), installs it in the Simulator and starts
Metro. After the first build, `npm run mobile` is enough. The `ios/` and
`android/` folders are generated by `expo prebuild` from `app.json` and are not
committed.

To use the API on this computer instead: `npm run dev` in one terminal, and
`EXPO_PUBLIC_API_URL=http://localhost:3000 npm run mobile` in another.

## Checks

The root scripts cover this folder: `npm run lint`, `npm run typecheck` (which
runs `tsc` here too) and `npm test`. Tests for the app's plain TypeScript (no
React Native imports) sit next to the code as `*.test.ts` and run in the root
Vitest.

Expo Router's typed routes are off: npm installs `expo-router` inside
`mobile/node_modules`, where the Expo CLI's type generator (in the root
`node_modules`) cannot find it.
