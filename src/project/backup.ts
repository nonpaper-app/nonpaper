import { unzipSync, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { isDesktop, pathOf } from "../desktop/tauriFs";
import { handleKey } from "./format";

/**
 * Automatic backups: a zip of the whole `.non` folder, kept outside the project (the app's data folder on
 * the desktop, the browser's private storage on the web), so a mistake in the project cannot reach it.
 * Backups are only ever opened as a new project: never over the one they come from.
 */

/** Hours between two backups of a project that keeps changing. */
export const BACKUP_EVERY_MS = 4 * 60 * 60 * 1000;
export const BACKUP_KEEP_DEFAULT = 10;
/** A zip cannot hold more than 4 GB: files past this total stay out, and the backup says it is partial. */
export const BACKUP_MAX_BYTES = 3 * 1024 ** 3;

const KEEP = "nonpaper:backups:keep";
/** How many backups of each project are kept on this computer; 0 turns them off. */
export const loadBackupKeep = () => {
  const v = localStorage.getItem(KEEP);
  const n = v === null ? BACKUP_KEEP_DEFAULT : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : BACKUP_KEEP_DEFAULT;
};
export const saveBackupKeep = (n: number) => localStorage.setItem(KEEP, String(n));

/** One file of the project folder. `size` and `modified` tell whether it changed, without reading it. */
export interface SourceFile {
  path: string;
  size: number;
  modified: number;
  read: () => Promise<Uint8Array>;
}

/** Where the backups of one project are kept. */
export interface BackupStore {
  list: () => Promise<{ name: string; size: number }[]>;
  /** Writes a whole file or, if `chunks` fails, nothing. */
  write: (name: string, chunks: AsyncIterable<Uint8Array>) => Promise<void>;
  read: (name: string) => Promise<Uint8Array>;
  remove: (name: string) => Promise<void>;
}

export interface Backup {
  name: string;
  size: number;
  at: Date;
  /** Some files were too large for the zip and were left out. */
  partial: boolean;
}

/* ---------- Names: the date, the state of the project, whether it is whole ---------- */

const NAME = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z-([0-9a-z]+)(-partial)?\.zip$/;
const nameFor = (at: Date, signature: string, partial: boolean) =>
  `${at.toISOString().slice(0, 19).replace(/:/g, "-")}Z-${signature}${partial ? "-partial" : ""}.zip`;

/** The backups, newest first. */
export async function listBackups(store: BackupStore): Promise<Backup[]> {
  return (await store.list())
    .flatMap(({ name, size }) => {
      const m = NAME.exec(name);
      return m ? [{ name, size, at: new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`), partial: !!m[6] }] : [];
    })
    .sort((a, b) => b.at.getTime() - a.at.getTime() || b.name.localeCompare(a.name));
}

const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
};
/** Changes when any file is added, removed or written. */
export const signatureOf = (files: SourceFile[]) =>
  fnv(
    files
      .map((f) => `${f.path}|${f.size}|${f.modified}`)
      .sort()
      .join("\n"),
  );

/* ---------- Making a backup ---------- */

/** Written once and already compressed: they are stored as they are, and read last, one at a time. */
const isMedia = (path: string) => /\.(png|jpe?g|gif|webp|pdf|mp4|m4v|mov|webm|ogg|mp3|m4a|wav|pmtiles|zip)$/i.test(path);
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

async function* zipChunks(texts: [string, Uint8Array][], media: SourceFile[]): AsyncGenerator<Uint8Array> {
  let out: Uint8Array[] = [];
  let failed: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failed = err;
    else out.push(chunk);
  });
  const add = (path: string, bytes: Uint8Array, store: boolean) => {
    const f = store ? new ZipPassThrough(path) : new ZipDeflate(path, { level: 6 });
    zip.add(f);
    f.push(bytes, true);
  };
  const take = () => {
    if (failed) throw failed;
    const ready = out;
    out = [];
    return ready;
  };
  for (const [path, bytes] of texts) {
    add(path, bytes, false);
    yield* take();
    await pause(); // the writer may be typing
  }
  for (const f of media) {
    add(f.path, await f.read(), true);
    yield* take();
    await pause();
  }
  zip.end();
  yield* take();
}

export interface BackupOptions {
  keep: number;
  now?: Date;
  /** Makes one even if the last is recent (a project just opened), though never without changes. */
  opening?: boolean;
  every?: number;
  maxBytes?: number;
}

/**
 * Makes a backup if it is due: the project changed since the last one, and it was just opened or enough
 * hours went by. Then drops the oldest beyond `keep`. Returns the new backup's name, or null.
 */
export async function backupIfDue(files: () => Promise<SourceFile[]>, store: BackupStore, o: BackupOptions): Promise<string | null> {
  if (o.keep <= 0) return null;
  const now = o.now ?? new Date();
  const existing = await listBackups(store);
  const last = existing[0];
  if (last && !o.opening && now.getTime() - last.at.getTime() < (o.every ?? BACKUP_EVERY_MS)) return null;

  // The texts are read together, and again if a save went through meanwhile, so they belong to the same moment.
  let found = await files();
  let signature = signatureOf(found);
  if (!found.some((f) => f.path === "project.json") || (last && NAME.exec(last.name)?.[5] === signature)) return null;
  let texts: [string, Uint8Array][] = [];
  for (let attempt = 0; ; attempt++) {
    let complete = true;
    texts = [];
    try {
      for (const f of found) if (!isMedia(f.path)) texts.push([f.path, await f.read()]);
    } catch {
      complete = false; // a file renamed or removed by a save
    }
    const again = await files();
    const after = signatureOf(again);
    if (complete && after === signature) break;
    if (attempt === 2) return null; // the project is being written all the time: the next round tries again
    found = again;
    signature = after;
  }

  const max = o.maxBytes ?? BACKUP_MAX_BYTES;
  let total = texts.reduce((n, [, b]) => n + b.length, 0);
  const media: SourceFile[] = [];
  let partial = false;
  // The smallest first: what stays out is the largest videos.
  for (const f of found.filter((x) => isMedia(x.path)).sort((a, b) => a.size - b.size)) {
    if (total + f.size > max) partial = true;
    else {
      total += f.size;
      media.push(f);
    }
  }

  const name = nameFor(now, signature, partial);
  await store.write(name, zipChunks(texts, media));
  await pruneBackups(store, o.keep);
  return name;
}

export async function pruneBackups(store: BackupStore, keep: number) {
  // Zero turns backups off: the ones already made stay.
  if (keep <= 0) return;
  for (const old of (await listBackups(store)).slice(keep)) await store.remove(old.name);
}

/* ---------- Reading the project folder ---------- */

/** Presence files change every half minute and mean nothing later; names with a dot belong to the system. */
const skip = (path: string, name: string) => name.startsWith(".") || path.startsWith("devices/");

export async function projectFiles(root: FileSystemDirectoryHandle): Promise<SourceFile[]> {
  const out: SourceFile[] = [];
  if (isDesktop()) {
    const { readDir, readFile, stat } = await import("@tauri-apps/plugin-fs");
    const walk = async (dir: string, prefix: string) => {
      for (const e of await readDir(dir)) {
        const path = prefix + e.name;
        if (skip(path, e.name)) continue;
        const full = `${dir}/${e.name}`;
        if (e.isDirectory) await walk(full, `${path}/`);
        else if (e.isFile) {
          const s = await stat(full);
          out.push({ path, size: s.size, modified: s.mtime?.getTime() ?? 0, read: () => readFile(full) });
        }
      }
    };
    await walk(pathOf(root).replace(/\/+$/, ""), "");
    return out;
  }
  const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
    for await (const [name, h] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
      const path = prefix + name;
      if (skip(path, name)) continue;
      if (h.kind === "directory") await walk(h as FileSystemDirectoryHandle, `${path}/`);
      else {
        const fh = h as FileSystemFileHandle;
        const f = await fh.getFile();
        out.push({ path, size: f.size, modified: f.lastModified, read: async () => new Uint8Array(await (await fh.getFile()).arrayBuffer()) });
      }
    }
  };
  await walk(root, "");
  return out;
}

/* ---------- Where backups live ---------- */

const slugged = (name: string) =>
  name
    .replace(/\.non$/, "")
    .normalize("NFD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .toLowerCase() || "project";

export async function backupStore(root: FileSystemDirectoryHandle): Promise<BackupStore> {
  if (isDesktop()) {
    const fs = await import("@tauri-apps/plugin-fs");
    const { appDataDir } = await import("@tauri-apps/api/path");
    const path = pathOf(root);
    const dir = `${(await appDataDir()).replace(/[\\/]+$/, "")}/backups/${slugged(root.name)}-${fnv(path)}`;
    return {
      list: async () => {
        if (!(await fs.exists(dir))) return [];
        const zips = (await fs.readDir(dir)).filter((e) => e.isFile && e.name.endsWith(".zip"));
        return Promise.all(zips.map(async (e) => ({ name: e.name, size: (await fs.stat(`${dir}/${e.name}`)).size })));
      },
      write: async (name, chunks) => {
        if (!(await fs.exists(dir))) await fs.mkdir(dir, { recursive: true });
        // Under another name until it is whole: a crash halfway leaves no broken backup in the list.
        const part = `${dir}/unfinished.part`;
        try {
          let first = true;
          for await (const c of grouped(chunks)) {
            await fs.writeFile(part, c, { append: !first });
            first = false;
          }
          await fs.rename(part, `${dir}/${name}`);
        } catch (e) {
          await fs.remove(part).catch(() => undefined);
          throw e;
        }
      },
      read: (name) => fs.readFile(`${dir}/${name}`),
      remove: (name) => fs.remove(`${dir}/${name}`),
    };
  }
  const base = await (await navigator.storage.getDirectory()).getDirectoryHandle("nonpaper-backups", { create: true });
  const dir = await base.getDirectoryHandle(`${slugged(root.name)}-${await handleKey(root)}`, { create: true });
  return {
    list: async () => {
      const out: { name: string; size: number }[] = [];
      for await (const [name, h] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries())
        if (h.kind === "file" && name.endsWith(".zip")) out.push({ name, size: (await (h as FileSystemFileHandle).getFile()).size });
      return out;
    },
    write: async (name, chunks) => {
      // The browser shows the file only when the stream closes.
      const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
      try {
        for await (const c of grouped(chunks)) await w.write(c as Uint8Array<ArrayBuffer>);
        await w.close();
      } catch (e) {
        await w.abort().catch(() => undefined);
        await dir.removeEntry(name).catch(() => undefined);
        throw e;
      }
    },
    read: async (name) => new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer()),
    remove: (name) => dir.removeEntry(name),
  };
}

/** Small pieces put together, so a thousand scenes are not thousands of writes. */
async function* grouped(chunks: AsyncIterable<Uint8Array>, size = 1 << 20): AsyncGenerator<Uint8Array> {
  let held: Uint8Array[] = [];
  let n = 0;
  const join = () => {
    const all = new Uint8Array(n);
    let at = 0;
    for (const c of held) {
      all.set(c, at);
      at += c.length;
    }
    held = [];
    n = 0;
    return all;
  };
  for await (const c of chunks) {
    held.push(c);
    n += c.length;
    if (n >= size) yield join();
  }
  if (n) yield join();
}

/* ---------- Opening a backup ---------- */

export class FolderNotEmptyError extends Error {}

/**
 * Unpacks a backup into a new, empty project folder, with a new title. Refuses a folder that already
 * holds a project: a backup never overwrites anything.
 */
export async function restoreBackup(bytes: Uint8Array, into: FileSystemDirectoryHandle, title: string) {
  let taken = true;
  try {
    await into.getFileHandle("project.json");
  } catch {
    taken = false;
  }
  if (taken) throw new FolderNotEmptyError(into.name);
  const files = Object.entries(unzipSync(bytes)).filter(([path]) => !path.endsWith("/") && !path.split("/").some((p) => p === ".." || p === ""));
  // project.json last: until everything is there, the folder is not a project.
  files.sort(([a], [b]) => Number(a === "project.json") - Number(b === "project.json"));
  for (const [path, data] of files) {
    const parts = path.split("/");
    const name = parts.pop()!;
    let dir = into;
    for (const p of parts) dir = await dir.getDirectoryHandle(p, { create: true });
    let content = data;
    if (path === "project.json") {
      const json = JSON.parse(new TextDecoder().decode(data)) as Record<string, unknown>;
      content = new TextEncoder().encode(JSON.stringify({ ...json, title }, null, 2) + "\n");
    }
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
    await w.write(new Blob([content as Uint8Array<ArrayBuffer>]));
    await w.close();
  }
}
