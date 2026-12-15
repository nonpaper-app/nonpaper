import { isDesktop } from "../desktop/tauriFs";

/**
 * Links to files that stay where they are, outside the project. On the desktop the file opens in its own
 * program; only files the writer picked on this computer do (src-tauri/src/outside.rs keeps the list).
 * A browser gives no path: it keeps a handle, by item, where it has that feature (Chrome, Edge).
 */
export type Outside = { name: string; path?: string };
export type OpenResult = "opened" | "revealed" | "downloaded" | "ask" | "missing" | "denied";

type Picker = { showOpenFilePicker?: (o?: { multiple?: boolean }) => Promise<FileSystemFileHandle[]> };
export const canLinkOutside = () => isDesktop() || "showOpenFilePicker" in window;

function handles<T>(run: (s: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode = "readonly"): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("nonpaper-outside", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = run(open.result.transaction("files", mode).objectStore("files"));
      req.onsuccess = () => (open.result.close(), resolve(req.result));
      req.onerror = () => (open.result.close(), reject(req.error));
    };
  });
}

/** Asks for the file an item links to. Null when the writer closes the dialog. */
export async function pickOutside(nodeId: string): Promise<Outside | null> {
  if (isDesktop()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<Outside | null>("outside_pick");
  }
  try {
    const [h] = await (window as Picker).showOpenFilePicker!({ multiple: false });
    await handles((s) => s.put(h, nodeId), "readwrite");
    return { name: h.name };
  } catch (e) {
    if ((e as DOMException)?.name === "AbortError") return null;
    throw e;
  }
}

/** Kinds a browser tab shows without running anything in them. */
const shown = /^(application\/pdf|image\/(png|jpeg|gif|webp)|audio\/|video\/)/;

/** "ask": never picked on this computer (or in this browser), so the writer must point at it first. */
export async function openOutside(nodeId: string, file: Outside, reveal = false): Promise<OpenResult> {
  if (isDesktop()) {
    if (!file.path) return "ask";
    const { invoke } = await import("@tauri-apps/api/core");
    try {
      return await invoke<"opened" | "revealed">("outside_open", { path: file.path, reveal });
    } catch (e) {
      if (e === "not-allowed") return "ask";
      if (e === "missing") return "missing";
      throw e;
    }
  }
  const h = await handles<FileSystemFileHandle | undefined>((s) => s.get(nodeId) as IDBRequest<FileSystemFileHandle | undefined>);
  if (!h) return "ask";
  if ((await h.requestPermission({ mode: "read" })) !== "granted") return "denied";
  let f: File;
  try {
    f = await h.getFile();
  } catch {
    return "missing";
  }
  const url = URL.createObjectURL(f);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  const a = document.createElement("a");
  a.href = url;
  // A page or a drawing would run in Nonpaper's own address: it is saved instead of shown.
  const tab = shown.test(f.type);
  if (tab) a.target = "_blank";
  else a.download = f.name;
  a.rel = "noopener";
  a.click();
  return tab ? "opened" : "downloaded";
}
