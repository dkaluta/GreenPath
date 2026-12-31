/**
 * These are Worker "bindings" - values that Cloudflare hands to the server at
 * runtime. They do NOT come from a .env file.
 *
 *   - Locally, from the un-prefixed lines in  .env
 *   - In production, from the Cloudflare dashboard: your Worker -> Settings
 *     -> Variables & Secrets (added as type "Secret")
 *
 * To add a secret of your own, like an API key: add it to .env WITHOUT a
 * VITE_ prefix, add it to this type, and add it as a Secret in Cloudflare.
 * Then read it in a route with `c.env.MY_API_KEY`.
 */
export type Bindings = {
  /** Your Supabase project URL, e.g. https://abcdefgh.supabase.co */
  SUPABASE_URL: string;
  /** The SECRET key (sb_secret_...). It bypasses all database rules.
   *  Never send this to the browser. Never put it in a VITE_ variable. */
  SUPABASE_SECRET_KEY: string;
  /**
   * The routing service for the whole country (services/router/), e.g.
   * http://localhost:8080. Optional: without it, routes are found in the
   * bundled cities only. See docs/07-country-routing.markdown.
   */
  ROUTER_URL?: string;
  /**
   * The routing service as a Cloudflare Container (server/container.ts,
   * wrangler.jsonc). When set, it is used instead of ROUTER_URL.
   */
  ROUTER?: DurableObjectNamespace;
  /** Sent to the routing service as a bearer token, if it asks for one. */
  ROUTER_TOKEN?: string;
  /**
   * Claude API key (sk-ant-...) for recognizing the trees in reported photos
   * (server/lib/treeRecognition.ts). Optional: without it, reports are saved
   * with ai_status "skipped". See docs/08-tree-contributions.markdown.
   */
  ANTHROPIC_API_KEY?: string;
  /**
   * The key the Hasadna's programs send to GET /api/hasadna/trees
   * (routes/hasadna.ts): a long random string, theirs alone. Optional:
   * without it that address answers 503.
   */
  HASADNA_API_KEY?: string;
  /**
   * The map's street trees as one PMTiles file (key trees.pmtiles), served
   * by server/routes/tiles.ts. Optional: without it the map has no trees.
   * See docs/09-tree-tiles.markdown.
   */
  TREE_TILES?: R2Bucket;
  /** The built web app (wrangler.jsonc "assets"), for pages the Worker edits. */
  ASSETS?: Fetcher;
  /**
   * Unlocks the brand font, TheBasics (routes/fonts.ts, scripts/fonts.mjs).
   * Optional: without it the font answers 404 and pages fall back to IBM
   * Plex.
   */
  FONTS_KEY?: string;
  /**
   * Apple WeatherKit, for home's greeting (routes/weather.ts): the key's .p8
   * file as downloaded, its key ID, the Apple Developer team ID and the
   * Services ID the key is for. Optional, all four or none: without them the
   * greeting goes by the hour alone. See docs/11-weather.markdown.
   */
  WEATHERKIT_KEY?: string;
  WEATHERKIT_KEY_ID?: string;
  WEATHERKIT_TEAM_ID?: string;
  WEATHERKIT_SERVICE_ID?: string;
  /**
   * Lock-screen alerts for a walk on the mobile web (routes/walkAlerts.ts):
   * the Durable Object that keeps each browser's alerts (walkAlerts.ts,
   * wrangler.jsonc), and the server's VAPID key pair, base64url, made by
   * `node scripts/vapid-keys.ts`. VAPID_SUBJECT is who runs the server, as
   * a mailto: or https: URL, for the push services. Optional: without them
   * the walk alerts only while its page is open.
   */
  WALK_ALERTS?: DurableObjectNamespace<import("./walkAlerts").WalkAlerts>;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  /**
   * Demo mode's level-up for the whole class (routes/demo.ts,
   * classLevelUp.ts). Optional: without it there is never one.
   */
  CLASS_LEVEL_UPS?: DurableObjectNamespace<
    import("./classLevelUp").ClassLevelUps
  >;
};

/** Things our own middleware adds to the request, for handlers to read. */
export type Variables = {
  /**
   * The logged-in person. Only the id: the email stays inside Supabase Auth
   * and is used only for account recovery, so no handler can leak it.
   * `temporary` is true for an account not saved with an email yet
   * (Supabase's anonymous sign-in).
   */
  user: { id: string; temporary?: boolean };
};

export type AppEnv = { Bindings: Bindings; Variables: Variables };
