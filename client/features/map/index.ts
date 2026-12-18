/*
 * The map, for every screen that shows one.
 *
 * A screen that opens over the map (a panel on desktop, a bottom sheet or
 * page on phones, in the home screen's frame) is a <MapScreen>; see
 * MapScreen.tsx. The rail, app menu and floating buttons are in chrome.tsx.
 *
 *     import { MapView, useUserLocation } from "@/features/map";
 *
 * Drawing on it (for example a route from the routing API):
 *
 *   - `lines`: MapLine[]. Each is { id, coordinates: [lng, lat][], kind }.
 *     kind "shade" is a thick leaf-green shaded stretch (the default), "sun"
 *     a stretch in the sun, "plain" anything else. `dimmed: true` fades a
 *     route that is not the chosen one. Split a route into one line per
 *     shaded or sunny stretch.
 *   - `markers`: MapMarker[]. Each is { id, position: [lng, lat], kind,
 *     label? }. kind "tree", "task" (a tree to check), "destination" or
 *     "start". On a walk, lines of kind "route" (what is left) and
 *     "walked" (dotted) are the design's navigation look; among routes to
 *     choose from, "chosen" (yellow) and "option" (green) its routes'. Over
 *     either yellow, "exposed" marks a sunny stretch in amber
 *     (routeLines and exposedLines in features/routes/lines.ts).
 *   - `verify`: the trees waiting to be verified (VerifyLayer): pills with
 *     a count far out, a badge with the species' stamp close up, and on a
 *     walk the route's trees with the next one large. `onSelect` opens a
 *     tree's card once its marker has grown.
 *   - `userLabel`: text beside the location dot, such as the distance left.
 *   - `onMarkerClick(id)` and `onLineClick(id)` say what was tapped.
 *   - `userLocation`: [lng, lat] for the location dot. useUserLocation()
 *     gives you one.
 *   - `ref`: a MapHandle with zoomIn, zoomOut, flyTo(center, zoom?) and
 *     fitTo(points), plus getMap() for the raw MapLibre map.
 *   - `insets`: how much of each side floating panels cover, so flyTo and
 *     fitTo keep the subject visible. Logical sides: start and end.
 *
 * Colours come from the --map-* tokens in client/styles/tokens.css, and
 * the style (style.ts) follows the app's light or dark theme
 * (client/lib/theme.ts) by itself. Pass plain
 * data: no colours, no MapLibre types.
 */

export { BottomSheet, type BottomSheetProps } from "./BottomSheet";
export {
  AppMenu,
  BackChevron,
  MapButton,
  MapControls,
  Rail,
  RailButton,
  View3DButton,
} from "./chrome";
export { useBack, useLocate } from "./hooks";
export { MapScreen, type MapScreenProps } from "./MapScreen";
export {
  ALL_FILTERS_ON,
  DEFAULT_CENTER,
  startFilters,
  DEFAULT_ZOOM,
  type MapFilter,
  type MapFilters,
  type MapInsets,
} from "./defaults";
export {
  MapView,
  type MapHandle,
  type MapViewProps,
  type PrintSnapshotOptions,
} from "./MapView";
export type { LngLat, MapLine, MapMarker } from "./overlays";
export { clusterTrees, verifyTreeFrom, type VerifyTree } from "./treesToVerify";
export type { VerifyLayer } from "./verifyLayer";
export { useUserLocation, type UserLocation } from "./useUserLocation";
export { OPEN_RECENTS } from "./openRecents";
