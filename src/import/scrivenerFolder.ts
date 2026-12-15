import { readDir, readFile } from "@tauri-apps/plugin-fs";
import { open } from "@tauri-apps/plugin-dialog";
import { unzipSync } from "fflate";
import { isDesktop, projectsArePackages } from "../desktop/tauriFs";
import { scrivFilesFromMap, type ScrivFiles } from "./scrivener";

/**
 * Where a Scrivener project comes from: its `.scriv` folder (a package on the Mac) or a zip of it.
 * Everything is read into memory first: a novel's project is a few megabytes of RTF and pictures.
 */

/** Asks for the `.scriv` and reads it; null if the writer closed the dialog. */
export async function pickScrivener(title: string): Promise<ScrivFiles | null> {
  if (isDesktop()) {
    // On the Mac a .scriv is a package, chosen like a file; elsewhere it is a folder.
    const path = projectsArePackages()
      ? await open({ directory: false, multiple: false, title, filters: [{ name: "Scrivener", extensions: ["scriv", "zip"] }] })
      : await open({ directory: true, multiple: false, title, recursive: true });
    if (!path) return null;
    if (/\.zip$/i.test(path)) return fromZip(await readFile(path));
    return scrivFilesFromMap(await readDesktopFolder(path));
  }
  if (!("showDirectoryPicker" in window)) {
    // Safari and Firefox cannot open folders: a zip of the .scriv instead.
    const zip = await pickFile(".zip,application/zip");
    return zip ? fromZip(new Uint8Array(await zip.arrayBuffer())) : null;
  }
  try {
    const dir = await window.showDirectoryPicker({ mode: "read", id: "scrivener" });
    return scrivFilesFromMap(await readBrowserFolder(dir));
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
}

/** A zipped `.scriv`, as Scrivener's own backups and Dropbox downloads come. */
export function fromZip(bytes: Uint8Array): ScrivFiles {
  const files = unzipSync(bytes);
  // macOS zips carry resource forks in __MACOSX/: they are not part of the project.
  return scrivFilesFromMap(new Map(Object.entries(files).filter(([name]) => !name.startsWith("__MACOSX/") && !name.endsWith("/"))));
}

async function readDesktopFolder(root: string) {
  const out = new Map<string, Uint8Array>();
  const walk = async (dir: string, prefix: string) => {
    for (const e of await readDir(dir)) {
      const path = `${dir}/${e.name}`;
      if (e.isDirectory) await walk(path, `${prefix}${e.name}/`);
      else if (e.isFile && !e.name.startsWith(".")) out.set(`${prefix}${e.name}`, await readFile(path));
    }
  };
  await walk(root.replace(/\/+$/, ""), "");
  return out;
}

async function readBrowserFolder(root: FileSystemDirectoryHandle) {
  const out = new Map<string, Uint8Array>();
  const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
    for await (const [name, h] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      if (h.kind === "directory") await walk(h as FileSystemDirectoryHandle, `${prefix}${name}/`);
      else if (!name.startsWith(".")) out.set(`${prefix}${name}`, new Uint8Array(await (await (h as FileSystemFileHandle).getFile()).arrayBuffer()));
    }
  };
  await walk(root, "");
  return out;
}

function pickFile(accept: string) {
  return new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
