import { isDesktop } from "../desktop/tauriFs";
import { netFetch } from "../desktop/http";

/**
 * Finding a place: coordinates typed or pasted (also from a Google Maps or OpenStreetMap link),
 * or an address searched with Nominatim, OpenStreetMap's geocoder. Its policy asks for at most
 * one request a second, no search-as-you-type and an identifying client: we search on Enter only,
 * and the desktop app says who it is (a web page cannot set its User-Agent, its Referer does it).
 */

export interface Found {
  name: string;
  lat: number;
  lng: number;
}

const valid = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** "45.6495, 13.7768", "45.6495 13.7768", a Google Maps link with @lat,lng or ?q=lat,lng, an OpenStreetMap link with #map=z/lat/lng. */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const t = text.trim();
  const patterns = [
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, // google.com/maps/@45.64,13.77,15z
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, // ?q=45.64,13.77
    /[#&?]map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/, // openstreetmap.org/#map=16/45.64/13.77
    /^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/, // 45.64, 13.77
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) {
      const [lat, lng] = [Number(m[1]), Number(m[2])];
      if (valid(lat, lng)) return { lat, lng };
    }
  }
  return null;
}

let last = 0;

export async function searchPlaces(query: string, language: string, signal?: AbortSignal): Promise<Found[]> {
  const coords = parseCoordinates(query);
  if (coords) return [{ name: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`, ...coords }];
  // One request a second, as Nominatim asks.
  const wait = last + 1000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(query)}&accept-language=${encodeURIComponent(language)}`;
  const headers: Record<string, string> = isDesktop() ? { "User-Agent": "Nonpaper (https://github.com/nonpaper-app/nonpaper)" } : {};
  const r = await netFetch(url, { headers, signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const rows = (await r.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((x) => ({ name: x.display_name, lat: Number(x.lat), lng: Number(x.lon) })).filter((x) => valid(x.lat, x.lng));
}
