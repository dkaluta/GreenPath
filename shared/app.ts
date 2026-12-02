/*
 * The phone app's identity on iOS: its Apple team and bundle identifier.
 * The Worker names it in /.well-known/apple-app-site-association so the app
 * may use this site's passkeys and open its email links; mobile/app.json
 * has the same values (ios.appleTeamId, ios.bundleIdentifier).
 */

export const APPLE_TEAM_ID = "3W55472NF6";
export const IOS_BUNDLE_ID = "il.org.greenpath.app";

/** Where the emailed sign-up and recovery link lands; opens the app. */
export const APP_AUTH_PATH = "/auth/app";

/** The web app's address, for links people share. */
export const SITE_URL = "https://greenpath.org.il";
