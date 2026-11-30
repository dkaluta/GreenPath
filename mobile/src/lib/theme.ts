import { Appearance } from "react-native";

/*
 * Light, dark, or the phone's own setting: the same choice as the web
 * app's menu (client/lib/theme.ts), under the same localStorage key, kept
 * on this phone only. Applied to the whole app through Appearance, so the
 * system colours, the sheets and the map all follow.
 */

export type ThemeSetting = "system" | "light" | "dark";

const KEY = "greenpath.theme";

export function readTheme(): ThemeSetting {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(setting: ThemeSetting) {
  Appearance.setColorScheme(setting === "system" ? "unspecified" : setting);
}

export function setTheme(setting: ThemeSetting) {
  try {
    localStorage.setItem(KEY, setting);
  } catch {
    // The choice just won't outlive the app.
  }
  applyTheme(setting);
}
