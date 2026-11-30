import { routeWords } from "@client/features/routes/words";
import { LANG, t } from "./i18n";

/**
 * Route numbers and names in the app's language: formatDuration,
 * formatShade, describeRoutes and the rest. The rules are the web's, in
 * client/features/routes/words.ts.
 */
export const words = routeWords(LANG, t);
