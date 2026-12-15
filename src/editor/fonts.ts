import { isDesktop } from "../desktop/tauriFs";

/**
 * The fonts on this computer, for the font menu.
 * - Desktop app: every installed family, from the system (src-tauri/src/fonts.rs).
 * - Chrome and Edge: every installed family through Local Font Access, after the writer allows it once.
 * - Elsewhere: the usual families of Windows, macOS and Linux, each kept only if it is really installed.
 */

/** Fonts that ship with Nonpaper: always there, in every browser and in exports. */
export const bundledFonts = ["Literata Variable", "EB Garamond Variable", "Fraunces Variable", "Courier Prime", "iA Writer Quattro", "Instrument Sans Variable"];

const COMMON = [
  "Arial", "Arial Narrow", "Avenir", "Avenir Next", "Baskerville", "Book Antiqua", "Bookman Old Style", "Calibri", "Cambria",
  "Candara", "Century Gothic", "Charter", "Cochin", "Consolas", "Constantia", "Corbel", "Courier", "Courier New", "DejaVu Sans",
  "DejaVu Serif", "Didot", "Futura", "Garamond", "Georgia", "Gill Sans", "Helvetica", "Helvetica Neue", "Hoefler Text",
  "Iowan Old Style", "Liberation Mono", "Liberation Sans", "Liberation Serif", "Lucida Grande", "Menlo", "Monaco", "Noto Sans",
  "Noto Serif", "Optima", "Palatino", "Palatino Linotype", "Rockwell", "Segoe UI", "Seravek", "SF Pro", "Tahoma", "Times",
  "Times New Roman", "Trebuchet MS", "Ubuntu", "Verdana",
];

interface LocalFont {
  family: string;
}
declare global {
  interface Window {
    queryLocalFonts?: () => Promise<LocalFont[]>;
  }
}

/** True where the browser can list fonts, once the writer allows it. */
export const canAskForFonts = () => !isDesktop() && typeof window !== "undefined" && "queryLocalFonts" in window;

const unique = (names: string[]) =>
  [...new Set(names.map((n) => n.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

/** Whether a family is installed: text in it measures differently from the generic fallbacks. */
function installed(family: string): boolean {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return false;
  const sample = "mmmmmmmmmmlli WQ@#0123";
  return ["monospace", "serif", "sans-serif"].some((base) => {
    c.font = `40px ${base}`;
    const w = c.measureText(sample).width;
    c.font = `40px "${family}", ${base}`;
    return c.measureText(sample).width !== w;
  });
}

let cache: string[] | undefined;

/**
 * Installed families. `ask` is true only from a click: Chrome shows its permission prompt then.
 * Without permission (or elsewhere) the common families that are installed.
 */
export async function systemFonts(ask = false): Promise<string[]> {
  if (cache) return cache;
  if (isDesktop()) {
    const { invoke } = await import("@tauri-apps/api/core");
    cache = unique(await invoke<string[]>("system_fonts"));
    return cache;
  }
  if (canAskForFonts()) {
    try {
      const state = await navigator.permissions.query({ name: "local-fonts" as PermissionName }).catch(() => undefined);
      if (ask || state?.state === "granted") {
        const fonts = await window.queryLocalFonts!();
        if (fonts.length) return (cache = unique(fonts.map((f) => f.family)));
      }
    } catch {
      // Refused or unavailable: the common families below.
    }
  }
  return unique(COMMON.filter(installed));
}
