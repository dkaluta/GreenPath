import { Hono } from "hono";
import type { ApiError } from "@shared/index";
import type { AppEnv } from "./env";
import { fail } from "./lib/errors";
import { requireAuth } from "./middleware/auth";
import { appleAppSite } from "./routes/appleAppSite";
import { collection } from "./routes/collection";
import { contributions } from "./routes/contributions";
import { coverage } from "./routes/coverage";
import { demo } from "./routes/demo";
import { exportRoutes } from "./routes/export";
import { fonts } from "./routes/fonts";
import { identify } from "./routes/identify";
import { hasadna } from "./routes/hasadna";
import { health } from "./routes/health";
import { challenges } from "./routes/challenges";
import { notes } from "./routes/notes";
import { maintenance } from "./routes/maintenance";
import { me } from "./routes/me";
import { passkeys } from "./routes/passkeys";
import { photos } from "./routes/photos";
import { places } from "./routes/places";
import { preview } from "./routes/preview";
import { routes } from "./routes/routes";
import { sharePage } from "./routes/sharePage";
import { tiles } from "./routes/tiles";
import { trees } from "./routes/trees";
import { reports } from "./routes/reports";
import { review } from "./routes/review";
import { uploads } from "./routes/uploads";
import { verifications } from "./routes/verifications";
import { walks } from "./routes/walks";
import { walkAlerts } from "./routes/walkAlerts";
import { where } from "./routes/where";
import { weather } from "./routes/weather";

/**
 * This is the server. It runs on Cloudflare Workers, NOT in the browser.
 *
 * Everything it handles lives under /api/*. Every other URL is served by the
 * browser app in client/ (see wrangler.jsonc).
 */
const app = new Hono<AppEnv>();

// ---------------------------------------------------------------------------
// Public routes. No login required.
// IMPORTANT: these must stay ABOVE the `app.use` line below. Hono runs things
// in the order you register them, and that order is what makes these public.
// ---------------------------------------------------------------------------
app.route("/api/health", health);
// The phone app's link to this site: passkeys and the emailed sign-in link.
app.route("/.well-known/apple-app-site-association", appleAppSite);
// Shade routing and trees: public, so planning a walk needs no account.
app.route("/api/routes", routes);
app.route("/api/trees", trees);
app.route("/api/tiles", tiles);
app.route("/api/coverage", coverage);
app.route("/api/places", places);
app.route("/api/where", where);
app.route("/api/weather", weather);
// A walk's alerts on a locked phone: a walk needs no account either.
app.route("/api/walk-alerts", walkAlerts);
// Demo mode's level-up for the class: anyone may ask, reviewers send (the
// route checks).
app.route("/api/demo", demo);
// Shared walks' link previews: the page's tags and the map picture.
app.route("/route", sharePage);
// The brand font, unlocked for the site's own pages (routes/fonts.ts).
app.route("/fonts/brand", fonts);
app.route("/api/preview", preview);
// Shared photos of approved reports: a signed link is the permission.
app.route("/api/photos", photos);
// Jobs for whoever runs the app: they check the server's key themselves.
app.route("/api/maintenance", maintenance);
// What we found that the national data lacks, for the Hasadna's own key.
app.route("/api/hasadna", hasadna);

// ---------------------------------------------------------------------------
// Everything registered BELOW this line requires a logged-in user.
// Requests without a valid token get a 401 and never reach the handler.
// ---------------------------------------------------------------------------
app.use("/api/*", requireAuth);

app.route("/api/me", me);
app.route("/api/passkeys", passkeys);
app.route("/api/uploads", uploads);
app.route("/api/reports", reports);
app.route("/api/identify", identify);
app.route("/api/verifications", verifications);
app.route("/api/walks", walks);
app.route("/api/collection", collection);
app.route("/api/contributions", contributions);
app.route("/api/challenges", challenges);
app.route("/api/notes", notes);
// Tree reports, for reviewers only (the route checks).
app.route("/api/review", review);
// The verified trees as a file, for the Hasadna's team only (the route checks).
app.route("/api/export", exportRoutes);

// Any /api/* URL we did not define above. Without this, an unknown API URL
// would fall through and return the HTML page, which is very confusing to debug.
app.all("/api/*", (c) =>
  fail(c, 404, "not_found", "There is no such address on the server."),
);

app.onError((err, c) => {
  console.error(err);
  return fail(c, 500, "internal_error", "Something went wrong on the server.");
});

// Proves the @shared alias resolves in the Workers build as well as the browser.
export type { ApiError };

// The routing service's container class, for the ROUTER binding (wrangler.jsonc).
export { RouterContainer } from "./container";
// Each browser's lock-screen walk alerts, for the WALK_ALERTS binding.
export { WalkAlerts } from "./walkAlerts";
// Demo mode's last level-up for the class, for the CLASS_LEVEL_UPS binding.
export { ClassLevelUps } from "./classLevelUp";

export default app;
