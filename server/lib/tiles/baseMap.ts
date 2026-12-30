import { decodeTile, type Tile, type TileId } from "../preview/routeMap";

/*
 * The map's own tiles (streets, parks, names) from OpenFreeMap, read on the
 * server: for a shared walk's picture and for a street's name.
 */

const TILEJSON = "https://tiles.openfreemap.org/planet";
const WEEK = 7 * 24 * 60 * 60;

/** OpenFreeMap's tile URL template; it changes with each weekly build. */
let tileTemplate: { url: string; until: number } | null = null;
async function tileUrl({ z, x, y }: TileId) {
  if (!tileTemplate || tileTemplate.until < Date.now()) {
    const json = await fetch(TILEJSON).then(
      (r) => r.json() as Promise<{ tiles: string[] }>,
    );
    tileTemplate = { url: json.tiles[0], until: Date.now() + 60 * 60 * 1000 };
  }
  return tileTemplate.url
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
}

export async function loadMapTile(id: TileId): Promise<Tile> {
  const response = await fetch(await tileUrl(id), {
    cf: { cacheTtl: WEEK, cacheEverything: true },
  });
  if (!response.ok)
    throw new Error(`tile ${id.z}/${id.x}/${id.y}: ${response.status}`);
  return decodeTile(id, await response.arrayBuffer());
}
