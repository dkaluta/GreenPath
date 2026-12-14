// Expo's Metro config, plus one Android-only redirect: `expo-symbols` goes
// through src/android/symbols.tsx, which draws each SF Symbol name the
// screens use as its Material Symbol. iOS resolves everything as before.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const SYMBOLS = path.resolve(__dirname, "src/android/symbols.tsx");
const resolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    platform === "android" &&
    moduleName === "expo-symbols" &&
    context.originModulePath !== SYMBOLS
  ) {
    return { type: "sourceFile", filePath: SYMBOLS };
  }
  return (resolveRequest ?? context.resolveRequest)(
    context,
    moduleName,
    platform,
  );
};

module.exports = config;
