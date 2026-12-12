/**
 * Pure astronomy for story dates: moon phase and sunrise/sunset. No network.
 * Accuracy is what a writer needs (moon within about a day, sun within a few minutes).
 */

const DAY_MS = 86_400_000;
const RAD = Math.PI / 180;

/** Mean synodic month in days. */
const SYNODIC = 29.530588853;
/** A known new moon: 2000-01-06 18:14 UTC. */
const NEW_MOON_EPOCH = Date.UTC(2000, 0, 6, 18, 14);
/** Half-width in days of the buckets centred on the four principal phases. */
const PRINCIPAL = 1.85;

export type MoonPhaseName =
  | "new"
  | "waxing-crescent"
  | "first-quarter"
  | "waxing-gibbous"
  | "full"
  | "waning-gibbous"
  | "last-quarter"
  | "waning-crescent";

/**
 * Moon phase at `date` from the mean synodic month since a known new moon.
 * `phase` is 0..1 (0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter) and
 * `illumination` the lit fraction of the disc.
 */
export function moonPhase(date: Date): { phase: number; illumination: number; name: MoonPhaseName } {
  const days = (date.getTime() - NEW_MOON_EPOCH) / DAY_MS;
  const age = ((days % SYNODIC) + SYNODIC) % SYNODIC;
  const phase = age / SYNODIC;
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const near = (centre: number) => Math.abs(age - centre * SYNODIC) <= PRINCIPAL;
  let name: MoonPhaseName;
  if (near(0) || near(1)) name = "new";
  else if (near(0.25)) name = "first-quarter";
  else if (near(0.5)) name = "full";
  else if (near(0.75)) name = "last-quarter";
  else if (phase < 0.25) name = "waxing-crescent";
  else if (phase < 0.5) name = "waxing-gibbous";
  else if (phase < 0.75) name = "waning-gibbous";
  else name = "waning-crescent";
  return { phase, illumination, name };
}

/** Julian date of a JavaScript time in ms. */
const toJulian = (ms: number) => ms / DAY_MS + 2440587.5;
/** JavaScript Date of a Julian date. */
const fromJulian = (jd: number) => new Date((jd - 2440587.5) * DAY_MS);

/**
 * Sunrise and sunset (sun's upper limb with refraction, zenith 90.833°) for the UTC calendar
 * day of `date`, at latitude `lat` and longitude `lng` (degrees, east positive), using the
 * NOAA / sunrise-equation approximation. Both are null when the sun stays above or below
 * the horizon all day (polar day or night). Returned Dates are absolute instants (UTC).
 */
export function sunTimes(date: Date, lat: number, lng: number): { sunrise: Date | null; sunset: Date | null } {
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const n = toJulian(midnight) + 0.5 - 2451545.0 + 0.0008; // days since J2000 at noon UTC
  const jStar = n - lng / 360; // mean solar noon
  const m = (((357.5291 + 0.98560028 * jStar) % 360) + 360) % 360; // solar mean anomaly
  const c = 1.9148 * Math.sin(m * RAD) + 0.02 * Math.sin(2 * m * RAD) + 0.0003 * Math.sin(3 * m * RAD);
  const lambda = (m + c + 180 + 102.9372) % 360; // ecliptic longitude
  const transit = 2451545.0 + jStar + 0.0053 * Math.sin(m * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const sinDecl = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDecl = Math.cos(Math.asin(sinDecl));
  const cosOmega = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDecl) / (Math.cos(lat * RAD) * cosDecl);
  if (!Number.isFinite(cosOmega) || cosOmega > 1 || cosOmega < -1) return { sunrise: null, sunset: null };
  const omega = Math.acos(cosOmega) / RAD; // hour angle in degrees
  return { sunrise: fromJulian(transit - omega / 360), sunset: fromJulian(transit + omega / 360) };
}
