import { APP_AUTH_PATH, APPLE_TEAM_ID, IOS_BUNDLE_ID } from "@shared/app";
import { Hono } from "hono";
import type { AppEnv } from "../env";

/**
 * GET /.well-known/apple-app-site-association: which iOS app belongs to
 * this site. Apple fetches it when the app is installed.
 *
 * - webcredentials: the app may use this site's passkeys, so a passkey made
 *   on the web signs in on the phone and the other way round.
 * - applinks: the emailed sign-up and recovery link (APP_AUTH_PATH) opens
 *   the app instead of the browser.
 *
 * Served as JSON, without redirects, as Apple requires.
 */
const appId = `${APPLE_TEAM_ID}.${IOS_BUNDLE_ID}`;

export const appleAppSiteAssociation = {
  webcredentials: { apps: [appId] },
  applinks: {
    details: [
      {
        appIDs: [appId],
        components: [{ "/": `${APP_AUTH_PATH}*` }],
      },
    ],
  },
};

export const appleAppSite = new Hono<AppEnv>().get("/", (c) =>
  c.json(appleAppSiteAssociation),
);
