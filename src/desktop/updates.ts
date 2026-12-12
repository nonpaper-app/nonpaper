import { isDesktop } from "./tauriFs";

/**
 * Update notices for the desktop app. Builds are not signed, so the app cannot replace itself:
 * once a day it asks GitHub for the latest release and, when it is newer, the status bar says so
 * with a link to download it. Nothing is sent but the request itself (no id, no version).
 */
export const RELEASES = "https://github.com/nonpaper-app/nonpaper/releases/latest";
const API = "https://api.github.com/repos/nonpaper-app/nonpaper/releases/latest";
const LAST_CHECK = "nonpaper.updateCheckedAt";
const SKIPPED = "nonpaper.updateSkipped";
const DAY = 24 * 60 * 60 * 1000;

/** Whether version `a` is newer than `b` ("v0.2.0" > "0.1.9"); pre-releases are never offered. */
export function isNewer(a: string, b: string): boolean {
  const parse = (v: string) => v.replace(/^v/, "").split(/[.+-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  if (/-/.test(a.replace(/^v/, ""))) return false;
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

export interface Update {
  version: string;
  url: string;
}

/** The newer release, if there is one and the writer has not set it aside; at most one request a day. */
export async function checkForUpdate(now = Date.now()): Promise<Update | null> {
  if (!isDesktop()) return null;
  const last = Number(localStorage.getItem(LAST_CHECK) ?? 0);
  if (now - last < DAY) return null;
  const { getVersion } = await import("@tauri-apps/api/app");
  const current = await getVersion();
  const r = await fetch(API, { headers: { accept: "application/vnd.github+json" } });
  localStorage.setItem(LAST_CHECK, String(now));
  if (!r.ok) return null;
  const rel = (await r.json()) as { tag_name?: string; html_url?: string; draft?: boolean; prerelease?: boolean };
  if (!rel.tag_name || rel.draft || rel.prerelease) return null;
  const version = rel.tag_name.replace(/^v/, "");
  if (!isNewer(version, current) || localStorage.getItem(SKIPPED) === version) return null;
  return { version, url: rel.html_url ?? RELEASES };
}

/** "Not this one": the notice comes back only for a later version. */
export const skipUpdate = (version: string) => localStorage.setItem(SKIPPED, version);
