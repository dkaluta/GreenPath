// Expo's Metro config, plus two changes.
//
// 1. Watch client/ and shared/. The phone imports them through the @client/*
// and @shared/* aliases in tsconfig.json, but Expo only watches the npm
// workspaces (mobile/) and the root node_modules/. Expo's on-demand file
// system still reads the files there the first time, so the app bundles,
// but nothing watches them: edits never reach the app until Metro restarts
// with --clear. Not the whole repo root: from the main checkout that would
// crawl every worktree in .claude/worktrees.
//
// 2. One Android-only redirect: `expo-symbols` goes through
// src/android/symbols.tsx, which draws each SF Symbol name the screens use
// as its Material Symbol. iOS resolves everything as before.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const ROOT = path.resolve(__dirname, "..");
config.watchFolders = [
  ...new Set([
    ...config.watchFolders,
    path.join(ROOT, "client"),
    path.join(ROOT, "shared"),
  ]),
];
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
