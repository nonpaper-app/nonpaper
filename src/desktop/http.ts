import { isDesktop } from "./tauriFs";

/**
 * fetch for services the browser cannot reach: some APIs refuse calls from a web page (CORS),
 * e.g. Black Forest Labs and Gemini images. The desktop app sends them from its own process
 * (Tauri HTTP plugin, hosts listed in src-tauri/capabilities/default.json); the browser uses plain fetch.
 */
export async function netFetch(input: string, init?: RequestInit): Promise<Response> {
  if (!isDesktop()) return fetch(input, init);
  const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
  return tauriFetch(input, init);
}

/** Services that only work from the desktop app, because they refuse calls from a web page. */
export const desktopOnly = (url: string) => !isDesktop() && /(^|\.)bfl\.ai\/|generativelanguage\.googleapis\.com\/v1beta\/interactions/.test(url);
