/**
 * The desktop app (Tauri) has no File System Access API: WebKit lacks it.
 * These classes give project/format.ts the same small surface it uses in the browser
 * (getDirectoryHandle, getFileHandle, getFile, createWritable, removeEntry, permissions),
 * backed by real paths on disk through @tauri-apps/plugin-fs.
 */
import { exists, mkdir, readDir, readFile, remove, writeFile } from "@tauri-apps/plugin-fs";
import { open } from "@tauri-apps/plugin-dialog";

export const isDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const join = (dir: string, name: string) => `${dir.replace(/\/+$/, "")}/${name}`;
const baseName = (path: string) => path.replace(/\/+$/, "").split("/").pop() ?? path;

const mimeFor = (name: string) => {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    json: "application/json",
    md: "text/markdown",
    fountain: "text/plain",
    excalidraw: "application/json",
  };
  return map[ext] ?? "";
};

const notFound = (path: string) => new DOMException(`${path} not found`, "NotFoundError");

class DesktopWritable {
  private parts: BlobPart[] = [];
  constructor(private path: string) {}
  async write(data: string | Blob | BufferSource) {
    this.parts.push(data as BlobPart);
  }
  async close() {
    await writeFile(this.path, new Uint8Array(await new Blob(this.parts).arrayBuffer()));
  }
}

class DesktopFileHandle {
  readonly kind = "file";
  readonly name: string;
  constructor(readonly path: string) {
    this.name = baseName(path);
  }
  async getFile() {
    return new File([await readFile(this.path)], this.name, { type: mimeFor(this.name) });
  }
  async createWritable() {
    return new DesktopWritable(this.path);
  }
}

export class DesktopDirectoryHandle {
  readonly kind = "directory";
  readonly name: string;
  constructor(readonly path: string) {
    this.name = baseName(path);
  }
  async getDirectoryHandle(name: string, options?: { create?: boolean }) {
    const p = join(this.path, name);
    if (!(await exists(p))) {
      if (!options?.create) throw notFound(p);
      await mkdir(p, { recursive: true });
    }
    return new DesktopDirectoryHandle(p);
  }
  async getFileHandle(name: string, options?: { create?: boolean }) {
    const p = join(this.path, name);
    if (!options?.create && !(await exists(p))) throw notFound(p);
    return new DesktopFileHandle(p);
  }
  async removeEntry(name: string, options?: { recursive?: boolean }) {
    await remove(join(this.path, name), { recursive: options?.recursive });
  }
  async *keys() {
    for (const e of await readDir(this.path)) yield e.name;
  }
  // The writer chose the folder in a system dialog: nothing more to ask.
  async queryPermission(): Promise<PermissionState> {
    return "granted";
  }
  async requestPermission(): Promise<PermissionState> {
    return "granted";
  }
}

/** The same object type format.ts expects from the browser. */
export const asHandle = (path: string) => new DesktopDirectoryHandle(path) as unknown as FileSystemDirectoryHandle;
export const pathOf = (h: FileSystemDirectoryHandle) => (h as unknown as DesktopDirectoryHandle).path;

/** On the Mac a `.non` project is a package, shown as one document: it is chosen like a file. */
export const projectsArePackages = () => /Mac/.test(navigator.userAgent);

export async function pickDesktopProject(title?: string) {
  if (!projectsArePackages()) return pickDesktopFolder(title);
  const path = await open({ directory: false, multiple: false, title, filters: [{ name: "Nonpaper", extensions: ["non"] }] });
  if (!path) throw new DOMException("No project chosen", "AbortError");
  return asHandle(path);
}

export async function pickDesktopFolder(title?: string) {
  const path = await open({ directory: true, multiple: false, title, recursive: true });
  if (!path) throw new DOMException("No folder chosen", "AbortError");
  return asHandle(path);
}
