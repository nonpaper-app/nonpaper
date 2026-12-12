import { Compression, PMTiles, TileType, zxyToTileId, type Header, type RangeResponse, type Source } from "pmtiles";
import { gzipSync } from "fflate";
import { netFetch } from "../desktop/http";

/**
 * The map of the story's places, kept inside the project (`maps/places.pmtiles`), so it works offline
 * and travels with the project. tile.openstreetmap.org forbids offline use and "save area" features;
 * Protomaps publishes a daily planet build as one PMTiles file and documents extracting a region from
 * it with range requests (what `pmtiles extract` does). We do the same for the box around the places,
 * then draw it on this computer with protomaps-leaflet. Map data © OpenStreetMap contributors (ODbL).
 */

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** The area as saved in project.json; its tiles are in `maps/places.pmtiles`. */
export interface MapArea {
  bounds: Bounds;
  /** The Protomaps build it came from (date), and when it was taken. */
  build: string;
  at: string;
  tiles: number;
  bytes: number;
}

const KM_LAT = 1 / 110.574;
const kmLng = (lat: number) => 1 / (111.32 * Math.cos((lat * Math.PI) / 180));

/** The box around the places, with a margin; null without placed places. Wider than `maxKm` it is cut around their centre. */
export function placesBounds(places: { lat?: number; lng?: number }[], marginKm = 2, maxKm = 30): Bounds | null {
  const pts = places.filter((p): p is { lat: number; lng: number } => p.lat != null && p.lng != null);
  if (!pts.length) return null;
  let south = Math.min(...pts.map((p) => p.lat)) - marginKm * KM_LAT;
  let north = Math.max(...pts.map((p) => p.lat)) + marginKm * KM_LAT;
  const mid = (south + north) / 2;
  let west = Math.min(...pts.map((p) => p.lng)) - marginKm * kmLng(mid);
  let east = Math.max(...pts.map((p) => p.lng)) + marginKm * kmLng(mid);
  const half = maxKm / 2;
  if (north - south > maxKm * KM_LAT) [south, north] = [mid - half * KM_LAT, mid + half * KM_LAT];
  const cx = (west + east) / 2;
  if (east - west > maxKm * kmLng(mid)) [west, east] = [cx - half * kmLng(mid), cx + half * kmLng(mid)];
  return { west, south, east, north };
}

const tileX = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const tileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

/** Every tile that touches the box, from `minZoom` to `maxZoom`. */
export function tilesIn(b: Bounds, minZoom: number, maxZoom: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const max = 2 ** z - 1;
    const [x0, x1] = [Math.max(0, tileX(b.west, z)), Math.min(max, tileX(b.east, z))];
    const [y0, y1] = [Math.max(0, tileY(b.north, z)), Math.min(max, tileY(b.south, z))];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([z, x, y]);
  }
  return out;
}

/* ---------- Writing a PMTiles v3 archive ---------- */

function varint(out: number[], n: number) {
  while (n >= 0x80) {
    out.push((n % 0x80) | 0x80);
    n = Math.floor(n / 0x80);
  }
  out.push(n);
}

export interface TileIn {
  z: number;
  x: number;
  y: number;
  data: Uint8Array;
}

/**
 * A PMTiles v3 archive (https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md): header,
 * one root directory (uncompressed), metadata JSON, then the tiles in tile-id order (clustered).
 * Tiles keep the compression they had in the source.
 */
export function writePmtiles(tiles: TileIn[], o: { tileType: TileType; tileCompression: Compression; bounds: Bounds; metadata: unknown }): Uint8Array {
  const sorted = tiles.map((t) => ({ ...t, id: zxyToTileId(t.z, t.x, t.y) })).sort((a, b) => a.id - b.id);
  let offset = 0;
  const entries = sorted.map((t) => {
    const e = { id: t.id, offset, length: t.data.length };
    offset += t.data.length;
    return e;
  });
  const dir: number[] = [];
  varint(dir, entries.length);
  let last = 0;
  for (const e of entries) varint(dir, e.id - last), (last = e.id);
  for (let i = 0; i < entries.length; i++) varint(dir, 1); // run length
  for (const e of entries) varint(dir, e.length);
  // 0 means "right after the previous tile", which is always true here except for the first.
  entries.forEach((e, i) => varint(dir, i > 0 && e.offset === entries[i - 1].offset + entries[i - 1].length ? 0 : e.offset + 1));
  const meta = new TextEncoder().encode(JSON.stringify(o.metadata ?? {}));

  const H = 127;
  const rootOff = H;
  const metaOff = rootOff + dir.length;
  const dataOff = metaOff + meta.length;
  const out = new Uint8Array(dataOff + offset);
  const v = new DataView(out.buffer);
  out.set(new TextEncoder().encode("PMTiles"), 0);
  out[7] = 3;
  const u64 = (at: number, n: number) => (v.setUint32(at, n % 2 ** 32, true), v.setUint32(at + 4, Math.floor(n / 2 ** 32), true));
  u64(8, rootOff);
  u64(16, dir.length);
  u64(24, metaOff);
  u64(32, meta.length);
  u64(40, dataOff); // no leaf directories
  u64(48, 0);
  u64(56, dataOff);
  u64(64, offset);
  u64(72, entries.length);
  u64(80, entries.length);
  u64(88, entries.length);
  out[96] = 1; // clustered
  out[97] = Compression.None; // directories and metadata
  out[98] = o.tileCompression;
  out[99] = o.tileType;
  const zooms = sorted.map((t) => t.z);
  out[100] = zooms.length ? Math.min(...zooms) : 0;
  out[101] = zooms.length ? Math.max(...zooms) : 0;
  const e7 = (n: number) => Math.round(n * 1e7);
  v.setInt32(102, e7(o.bounds.west), true);
  v.setInt32(106, e7(o.bounds.south), true);
  v.setInt32(110, e7(o.bounds.east), true);
  v.setInt32(114, e7(o.bounds.north), true);
  out[118] = out[101];
  v.setInt32(119, e7((o.bounds.west + o.bounds.east) / 2), true);
  v.setInt32(123, e7((o.bounds.south + o.bounds.north) / 2), true);
  out.set(dir, rootOff);
  out.set(meta, metaOff);
  let at = dataOff;
  for (const t of sorted) out.set(t.data, at), (at += t.data.length);
  return out;
}

/** A PMTiles source over bytes in memory (a saved area). */
export class BytesSource implements Source {
  constructor(
    private bytes: Uint8Array,
    private key = "area",
  ) {}
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const s = this.bytes.subarray(offset, offset + length);
    return { data: s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength) as ArrayBuffer };
  }
  getKey() {
    return this.key;
  }
}

/* ---------- Taking the area from the Protomaps daily build ---------- */

const BUILDS = "https://build-metadata.protomaps.dev/builds.json";
const BUILD_HOST = "https://build.protomaps.com/";

/** Range requests through the desktop app's HTTP (the build sends no CORS headers). */
class RangeSource implements Source {
  constructor(private url: string) {}
  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    const r = await netFetch(this.url, { headers: { range: `bytes=${offset}-${offset + length - 1}` }, signal });
    if (r.status !== 206 && r.status !== 200) throw new Error(`HTTP ${r.status}`);
    const data = await r.arrayBuffer();
    // A server that ignores Range sends the whole file: never on the planet build, but cut to be safe.
    return { data: r.status === 200 ? data.slice(offset, offset + length) : data };
  }
  getKey() {
    return this.url;
  }
}

/** Zoom 15 is the build's most detailed level: streets and buildings, enough for a story's places. */
export const AREA_MAX_ZOOM = 15;

export async function downloadArea(bounds: Bounds, o: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {}): Promise<{ bytes: Uint8Array; area: MapArea }> {
  const builds = (await (await netFetch(BUILDS, { signal: o.signal })).json()) as { key: string }[];
  const key = builds[builds.length - 1].key;
  const archive = new PMTiles(new RangeSource(BUILD_HOST + key));
  const header: Header = await archive.getHeader();
  const metadata = await archive.getMetadata();
  const wanted = tilesIn(bounds, 0, Math.min(AREA_MAX_ZOOM, header.maxZoom));
  const tiles: TileIn[] = [];
  let done = 0;
  // A few at a time: kind to the server, and the directories are cached after the first ones.
  for (let i = 0; i < wanted.length; i += 6) {
    const batch = await Promise.all(
      wanted.slice(i, i + 6).map(async ([z, x, y]) => {
        const r = await archive.getZxy(z, x, y, o.signal);
        // The reader hands tiles back decompressed: they are stored gzipped again, as in the build.
        return r ? { z, x, y, data: gzipSync(new Uint8Array(r.data)) } : null;
      }),
    );
    for (const t of batch) if (t) tiles.push(t);
    done += batch.length;
    o.onProgress?.(done, wanted.length);
  }
  const bytes = writePmtiles(tiles, { tileType: header.tileType, tileCompression: Compression.Gzip, bounds, metadata });
  return { bytes, area: { bounds, build: key.replace(/\.pmtiles$/, ""), at: new Date().toISOString(), tiles: tiles.length, bytes: bytes.length } };
}
