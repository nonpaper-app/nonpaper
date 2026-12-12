/**
 * The weather on a day of the story, from the free Open-Meteo historical archive (ERA5 reanalysis, from 1940).
 * Only asked when the writer clicks: the request carries the place's coordinates and the date, nothing else.
 */

export const WEATHER_FROM_YEAR = 1940;

export interface DayWeather {
  code: number;
  tMax: number;
  tMin: number;
  rain: number;
  windMax: number;
  windDir: number;
}

const cache = new Map<string, DayWeather | null>();

export async function weatherOn(day: string, lat: number, lng: number, signal?: AbortSignal): Promise<DayWeather | null> {
  const key = `${day}|${lat.toFixed(2)}|${lng.toFixed(2)}`;
  if (cache.has(key)) return cache.get(key)!;
  const url =
    `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}` +
    `&start_date=${day}&end_date=${day}&timezone=auto` +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant";
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(String(r.status));
  const d = (await r.json()).daily;
  const out: DayWeather | null =
    d && d.weather_code?.[0] != null
      ? {
          code: d.weather_code[0],
          tMax: d.temperature_2m_max[0],
          tMin: d.temperature_2m_min[0],
          rain: d.precipitation_sum[0],
          windMax: d.wind_speed_10m_max[0],
          windDir: d.wind_direction_10m_dominant[0],
        }
      : null;
  cache.set(key, out);
  return out;
}

/** WMO weather codes grouped into the few words a writer needs. */
export function weatherKind(code: number): "clear" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "storm" {
  if (code <= 1) return "clear";
  if (code <= 3) return "cloudy";
  if (code <= 48) return "fog";
  if (code <= 57) return "drizzle";
  if (code <= 67 || (code >= 80 && code <= 82)) return "rain";
  if (code <= 77 || code === 85 || code === 86) return "snow";
  return "storm";
}

/** Where the wind comes from, as one of eight compass points (N, NE, E…). */
export const compass = (deg: number) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
