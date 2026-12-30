import { isDesktop } from "./tauriFs";

/**
 * Updates for the desktop app. Once a day the app asks for the latest release. Releases carry a
 * signature made with Nonpaper's own update key (not Apple's or Microsoft's), so the app can
 * download the new version, check it and restart into it ("Update and restart"). When that is not
 * possible (an older release without the signature, a .deb or .rpm install), it falls back to
 * a notice with a link to download it. Nothing is sent but the request itself (no id, no version).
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
  /** Downloads, checks and installs the update, then restarts the app; absent when it can only be downloaded. */
  install?: () => Promise<void>;
}

/** The newer release, if there is one and the writer has not set it aside; at most one check a day. */
export async function checkForUpdate(now = Date.now()): Promise<Update | null> {
  if (!isDesktop()) return null;
  const last = Number(localStorage.getItem(LAST_CHECK) ?? 0);
  if (now - last < DAY) return null;
  localStorage.setItem(LAST_CHECK, String(now));
  const update = (await signedUpdate()) ?? (await releaseNotice());
  if (!update || localStorage.getItem(SKIPPED) === update.version) return null;
  return update;
}

/** The update the app can install itself, from the release's signed latest.json; undefined when that check fails. */
async function signedUpdate(): Promise<Update | null | undefined> {
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const found = await check();
    if (!found) return null;
    return {
      version: found.version.replace(/^v/, ""),
      url: RELEASES,
      install: async () => {
        await found.downloadAndInstall();
        const { relaunch } = await import("@tauri-apps/plugin-process");
        await relaunch();
      },
    };
  } catch {
    return undefined;
  }
}

/** A newer release on GitHub, to download by hand. */
async function releaseNotice(): Promise<Update | null> {
  const { getVersion } = await import("@tauri-apps/api/app");
  const current = await getVersion();
  const r = await fetch(API, { headers: { accept: "application/vnd.github+json" } });
  if (!r.ok) return null;
  const rel = (await r.json()) as { tag_name?: string; html_url?: string; draft?: boolean; prerelease?: boolean };
  if (!rel.tag_name || rel.draft || rel.prerelease) return null;
  const version = rel.tag_name.replace(/^v/, "");
  if (!isNewer(version, current)) return null;
  return { version, url: rel.html_url ?? RELEASES };
}

/** "Not this one": the notice comes back only for a later version. */
export const skipUpdate = (version: string) => localStorage.setItem(SKIPPED, version);
