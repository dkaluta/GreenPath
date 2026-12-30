# 11 · Android

The phone app in `mobile/` began as an iPhone app: SwiftUI through `@expo/ui`,
Liquid Glass and SF Symbols. This guide says what of it is iOS-only, how the
Android version stands in for each piece, and what is still to do.

Each platform gets its own look over the same layout and colours, the Figma's
first:

- iOS: the Figma "Ready for dev" screens (page `1051:1414`) as Liquid Glass.
- Android: the Figma page **"Android · M3 Expressive"** (file
  `0o5WXuCJZgpvKmoM8FypEF`, page `1066:8`): home `1066:9`, route choice
  `1066:10`, navigation and verify `1066:11`, camera `1066:12`, garden
  `1066:13`, verified loading `1066:14`, splash `1066:15` and the legend
  `1067:29`.

## How the Android files sit beside the iOS ones

Metro picks `name.android.tsx` over `name.tsx` on Android, and so does Expo
Router for a screen. TypeScript always reads `name.tsx`, so an Android file must
keep the props and exports of the file it replaces. The iOS files are left as
they are; the one shared change is `src/navigation/useGuidance.ts`, the
navigation logic moved out of `app/navigate.tsx` so both screens can call it.

Android-only helpers are in `src/android/`:

- `m3.ts`: the Figma's colours as Material 3 roles, and its shape scale.
- `ExpressiveShape.tsx`: M3 Expressive shapes (cookies, sunny, …) drawn by
  Jetpack Compose (`@expo/ui/jetpack-compose`, `clip(Shapes.Material…)`), with
  React Native content on top.
- `MapSheet.tsx`: a standard bottom sheet that stays over the map and stops at a
  few heights; it calls `onDismiss` once down, as SwiftUI's sheet does, so the
  screens that wait for it run unchanged.
- `symbols.tsx`: `metro.config.js` sends `expo-symbols` here on Android. It
  draws each SF Symbol name the screens use as the Material Symbol that means
  the same (`SF_TO_MATERIAL`). A name missing from the table draws nothing: add
  it there.

## The survey: what is iOS-only

| Piece                                                | Where                                            | Android                                                                |
| ---------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| SwiftUI sheets (`BottomSheet`, detents)              | `HomeSheet.tsx`, `routes/RouteSheet.tsx`         | `*.android.tsx` on `MapSheet`                                          |
| SwiftUI map buttons and menu                         | `MapControls.tsx`                                | `MapControls.android.tsx`: brown toolbar, cookie FAB, M3 menu          |
| SwiftUI avatar (`Gauge`)                             | `ProfileAvatar.tsx`                              | cookie-9 avatar in a wavy progress ring (Compose)                      |
| SwiftUI forms                                        | `app/walk.tsx`, `app/search.tsx`                 | `walk.android.tsx`, `search.android.tsx`                               |
| SwiftUI screens                                      | `app/signin.tsx`, `app/collection.tsx`           | not yet                                                                |
| Liquid Glass (`expo-glass-effect`)                   | `components/Brand.tsx` `BrandGlass`              | solid M3 panes (`Brand.android.tsx`)                                   |
| Glass buttons                                        | `GlassButton.tsx`                                | M3 buttons (`GlassButton.android.tsx`)                                 |
| SF Symbols (`expo-symbols`)                          | everywhere                                       | Material Symbols through `src/android/symbols.tsx`                     |
| Navigation layout                                    | `app/navigate.tsx`                               | `navigate.android.tsx` over `useGuidance`                              |
| Live Activity (`expo-widgets`)                       | `navigation/WalkActivity.tsx`                    | skipped (`Platform.OS` check); a foreground-service notification later |
| Match, thanks, level-up, summary                     | `src/check/`, `app/summary.tsx`                  | the same files; see "The check and the summary" below                  |
| Photo normalising, Swift module                      | `modules/tree-photo`                             | `treePhoto.android.ts` rejects for now                                 |
| The sheet's edge as drawn, Swift module              | `modules/sheet-edge`, `components/SheetEdge.tsx` | the sheet reports it itself (`android/MapSheet.tsx`)                   |
| Passkeys (Associated Domains)                        | `lib/passkeys.ts`, `app.json`                    | needs `assetlinks.json` on the site; not yet                           |
| Dynamic colours (`DynamicColorIOS`, `PlatformColor`) | `theme/colors.ts`                                | already falls back to the light values                                 |

## The check and the summary

The match, thanks, level-up and summary screens are shared: plain React Native
with the panes and symbols above. They have not been looked at on Android yet,
and there they lack:

- **Sign-in.** Checks and walks are saved to a temporary account, so nobody has
  to sign in. Saving that account, or moving it into another, does need the
  sign-in sheet, which is SwiftUI and has no Android side yet.
- **The TreePhoto module's Kotlin side.** `treePhoto.android.ts` rejects every
  photo, so the match, thanks and level-up screens cannot be reached. It needs
  the `normalize` the Swift module has.
- **The camera's own design** (Figma `1066:12`).

## Configuration

`app.json`'s `android` block: the package `il.org.greenpath.app`, an adaptive
icon (the iOS icon's tree on the #f5f5f5 background, with a monochrome layer for
themed icons: `assets/icon-android-*.png`), and only the permissions the app
uses: location while in use and the camera. Location keeps coming while the
screen is off during navigation through a foreground service
(`isAndroidForegroundServiceEnabled`), started from the screen, so background
location is not asked for. The microphone, background location and storage are
blocked.

## Running it

```bash
cd mobile
npx expo run:android
```

Prebuild writes `mobile/android/`, which is not committed. The build needs the
Android SDK (`ANDROID_HOME`, usually `~/Library/Android/sdk`), JDK 17 and an
emulator with a phone image: for example
`system-images;android-36;google_apis;arm64-v8a` and an AVD made from it.
TheBasics is embedded when `mobile/assets/fonts/` has it, as on iOS.

## Still to do

- Sign-in, the garden (collection), the camera and the verified screen on
  Android (Figma `1066:12`–`1066:14`).
- The TreePhoto module's Kotlin side, so tree photos can be sent and trees
  checked.
- A look at the check's screens and the summary on an Android phone.
- Passkeys on Android: Digital Asset Links on the website.
- A navigation notification in place of the Live Activity.
- Dark theme for the Android panes (the Figma page is light only).
