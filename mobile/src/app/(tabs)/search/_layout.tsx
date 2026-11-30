import { Stack } from "expo-router";
import { useColorScheme } from "react-native";
import { brand } from "@/theme/colors";

export default function SearchLayout() {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return <Stack screenOptions={{ headerTintColor: brand[scheme].tint }} />;
}
