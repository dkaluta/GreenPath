import { Container } from "@cloudflare/containers";

/*
 * The routing service (services/router/) as a Cloudflare Container: one
 * instance, behind the Worker's ROUTER binding, never public. The Worker
 * reaches it through lib/routing/remote.ts. See docs/07-country-routing.markdown.
 *
 * It sleeps after a day without requests, so it is warm all the time the
 * app is in use; waking takes a few seconds (starting the image and reading
 * the country's graph).
 */
export class RouterContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "24h";
}
