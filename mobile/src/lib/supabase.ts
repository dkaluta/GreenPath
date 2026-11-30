import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { setTokenSource } from "./api";

/*
 * Supabase Auth for the phone: the same project as the web (its public URL
 * and publishable key, from mobile/.env; see .env.example). The session is
 * kept in the localStorage that expo-sqlite provides, and refreshed while
 * the app is in front, as Supabase recommends for React Native.
 */

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** False until mobile/.env has the two values. */
export const SUPABASE_ENABLED = Boolean(URL && KEY);

export const supabase = createClient(
  URL || "https://not-configured.supabase.co",
  KEY || "not-configured",
  {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      experimental: { passkey: true },
    },
  },
);

AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

// Every API call carries the signed-in person's token.
setTokenSource(async () => {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
});
