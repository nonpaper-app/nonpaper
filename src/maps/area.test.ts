import { gzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { Compression, PMTiles, TileType } from "pmtiles";
import { BytesSource, placesBounds, tilesIn, writePmtiles } from "./area";

describe("the map of the story's places, offline", () => {
  it("frames the places with a margin, and keeps a sprawling story to a city's size", () => {
    const b = placesBounds([{ lat: 45.6495, lng: 13.7768 }, { lat: 45.6435, lng: 13.7562 }, {}])!;
    expect(b.south).toBeLessThan(45.6435);
    expect(b.north).toBeGreaterThan(45.6495);
    expect(b.east - b.west).toBeLessThan(0.1);
    const wide = placesBounds([{ lat: 45.6, lng: 13.7 }, { lat: 41.9, lng: 12.5 }], 2, 30)!;
    expect(wide.north - wide.south).toBeLessThan(0.3);
    expect(placesBounds([{}])).toBeNull();
  });

  it("lists the tiles over the area at each zoom", () => {
    const b = placesBounds([{ lat: 45.6495, lng: 13.7768 }])!;
    const tiles = tilesIn(b, 0, 15);
    expect(tiles.filter(([z]) => z === 0)).toEqual([[0, 0, 0]]);
    // A 4 km square at zoom 15 is a few tiles a side, not thousands.
    expect(tiles.filter(([z]) => z === 15).length).toBeGreaterThan(4);
    expect(tiles.length).toBeLessThan(150);
  });

  it("writes a PMTiles archive the reference reader opens", async () => {
    const b = { west: 13.7, south: 45.6, east: 13.8, north: 45.7 };
    const tiles = tilesIn(b, 0, 12).map(([z, x, y]) => ({ z, x, y, data: gzipSync(new TextEncoder().encode(`tile ${z}/${x}/${y}`)) }));
    const bytes = writePmtiles(tiles, { tileType: TileType.Mvt, tileCompression: Compression.Gzip, bounds: b, metadata: { attribution: "© OpenStreetMap" } });
    const p = new PMTiles(new BytesSource(bytes));
    const h = await p.getHeader();
    expect([h.minZoom, h.maxZoom, h.numAddressedTiles, h.clustered]).toEqual([0, 12, tiles.length, true]);
    expect(h.minLon).toBeCloseTo(13.7);
    for (const [z, x, y] of tilesIn(b, 0, 12)) {
      const t = await p.getZxy(z, x, y);
      expect(new TextDecoder().decode(t!.data)).toBe(`tile ${z}/${x}/${y}`);
    }
    expect(await p.getZxy(12, 0, 0)).toBeUndefined();
    expect(await p.getMetadata()).toEqual({ attribution: "© OpenStreetMap" });
  });
});
