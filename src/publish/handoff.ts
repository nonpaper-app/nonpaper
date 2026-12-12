import { isDesktop } from "../desktop/tauriFs";
import { download } from "../export/source";

/**
 * Handing the book to other programs. On the desktop app: Calibre adds it to the writer's library
 * (`calibredb add`), and Send to Kindle gets the EPUB shown in Finder, ready to drag into Amazon's page.
 * In the browser, the file is saved and the writer finishes by hand.
 * Amazon offers no public API for Send to Kindle: e-mail or its web page are the only ways in.
 */

export const sendToKindleUrl = (lang: string) => (lang.startsWith("it") ? "https://www.amazon.it/sendtokindle" : "https://www.amazon.com/sendtokindle");

async function openUrl(url: string) {
  if (isDesktop()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else window.open(url, "_blank", "noopener");
}

export async function sendToKindle(epub: Uint8Array, name: string, lang: string): Promise<"revealed" | "downloaded"> {
  if (isDesktop()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("reveal_file", { name, bytes: Array.from(epub) });
    await openUrl(sendToKindleUrl(lang));
    return "revealed";
  }
  await download(new Blob([epub as BlobPart], { type: "application/epub+zip" }), name);
  await openUrl(sendToKindleUrl(lang));
  return "downloaded";
}

export type CalibreOutcome = "added" | "opened" | "missing" | "browser";

export async function addToCalibre(epub: Uint8Array, name: string): Promise<CalibreOutcome> {
  if (!isDesktop()) {
    await download(new Blob([epub as BlobPart], { type: "application/epub+zip" }), name);
    return "browser";
  }
  const { invoke } = await import("@tauri-apps/api/core");
  const r = await invoke<{ outcome: CalibreOutcome }>("calibre_add", { name, bytes: Array.from(epub) });
  return r.outcome;
}

export { openUrl };
