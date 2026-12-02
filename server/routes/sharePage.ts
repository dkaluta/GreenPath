import { Hono } from "hono";
import type { AppEnv } from "../env";
import { previewText, readSharedWalk } from "../lib/preview/share";

/*
 * GET /route: the app's page (index.html, from the static assets), with the
 * link preview's tags (Open Graph and Twitter) set for the walk the link
 * shares. WhatsApp, Telegram, iMessage and the rest read only the HTML they
 * fetch and run no JavaScript, so the tags must be in the page as sent.
 *
 * index.html carries the app's own tags; this sets their content, and
 * points og:image at the walk's map (./preview.ts) when the link names one.
 * wrangler.jsonc sends /route here first ("run_worker_first").
 */

export const sharePage = new Hono<AppEnv>().get("/", async (c) => {
  const url = new URL(c.req.url);
  if (!c.env.ASSETS) return c.notFound();
  const page = await c.env.ASSETS.fetch(new URL("/", url));
  if (!page.ok || !page.headers.get("content-type")?.includes("text/html"))
    return page;

  const { title, description } = previewText(url.searchParams);
  const image = readSharedWalk(url.searchParams)
    ? new URL(`/api/preview/route.png${url.search}`, url).toString()
    : null;

  const set = (value: string) => ({
    element(element: Element) {
      element.setAttribute("content", value);
    },
  });
  let rewriter = new HTMLRewriter()
    .on("title", {
      element(element) {
        element.setInnerContent(title);
      },
    })
    .on('meta[property="og:title"]', set(title))
    .on('meta[name="twitter:title"]', set(title))
    .on('meta[name="description"]', set(description))
    .on('meta[property="og:description"]', set(description))
    .on('meta[property="og:url"]', set(url.toString()));
  if (image)
    rewriter = rewriter
      .on('meta[property="og:image"]', set(image))
      .on('meta[property="og:image:width"]', set("1200"))
      .on('meta[property="og:image:height"]', set("630"))
      .on('meta[name="twitter:card"]', set("summary_large_image"));
  return rewriter.transform(
    new Response(page.body, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-cache",
      },
    }),
  );
});
