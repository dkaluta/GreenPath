import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { routeWords } from "./words";

/*
 * What each route on the choice screen is called, and the line under its
 * name, in the page's language. The rules are in ./words.ts, shared with
 * the phone app.
 */

export { LOW_SHADE, type DescribedRoute, type RouteName } from "./words";

export const { describeRoutes } = routeWords(LANG, t);
