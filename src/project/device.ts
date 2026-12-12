import { isDesktop } from "../desktop/tauriFs";

/** This device, as other devices sharing the project folder see it. */

const KEY = "nonpaper.deviceId";

let cached: string | null = null;

/** Read once: the id stays the same for as long as the app is open. */
export function deviceId(): string {
  if (cached) return cached;
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID().slice(0, 8);
    localStorage.setItem(KEY, id);
  }
  return (cached = id);
}

/** A name until the writer gives one: the system, and whether it is the app or a browser. */
export function defaultDeviceName(): string {
  const ua = navigator.userAgent;
  const system = /iPhone|iPad/.test(ua) ? "iPad" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "";
  return isDesktop() ? system || "Desktop" : `${system ? `${system}, ` : ""}browser`;
}
