import { initWasm, Resvg } from "@resvg/resvg-wasm";
// The Cloudflare Vite plugin hands a .wasm import over as a WebAssembly.Module.
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";
import { palettePng } from "./palettePng";

/*
 * SVG to PNG in the Worker, with resvg (Rust, as WebAssembly). Link
 * previews need a PNG or JPEG: WhatsApp, Telegram and iMessage ignore SVG.
 * Written as a paletted PNG (./palettePng.ts), to stay small.
 */

let ready: Promise<void> | null = null;

export async function svgToPng(svg: string): Promise<Uint8Array> {
  ready ??= initWasm(resvgWasm).catch((error: unknown) => {
    // resvg keeps its own module state: after a hot reload it is set up.
    if (error instanceof Error && /already initialized/i.test(error.message))
      return;
    ready = null;
    throw error;
  });
  await ready;
  const image = new Resvg(svg).render();
  return palettePng(image.pixels, image.width, image.height);
}
