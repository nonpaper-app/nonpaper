import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import { backupIfDue, FolderNotEmptyError, listBackups, restoreBackup, type BackupStore, type SourceFile } from "./backup";

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);

function memStore() {
  const files = new Map<string, Uint8Array>();
  const store: BackupStore = {
    list: async () => [...files].map(([name, b]) => ({ name, size: b.length })),
    write: async (name, chunks) => {
      const all: number[] = [];
      for await (const c of chunks) all.push(...c);
      files.set(name, Uint8Array.from(all));
    },
    read: async (name) => files.get(name)!,
    remove: async (name) => void files.delete(name),
  };
  return { store, files };
}

function project(init: Record<string, string>) {
  let clock = 1;
  const files = new Map(Object.entries(init).map(([p, s]) => [p, { data: enc(s), modified: clock }]));
  return {
    set: (p: string, s: string) => files.set(p, { data: enc(s), modified: ++clock }),
    remove: (p: string) => files.delete(p),
    list: async (): Promise<SourceFile[]> =>
      [...files].map(([path, f]) => ({
        path,
        size: f.data.length,
        modified: f.modified,
        read: async () => {
          if (!files.has(path)) throw new Error("gone");
          return files.get(path)!.data;
        },
      })),
  };
}

const at = (h: number) => new Date(Date.UTC(2026, 11, 15, h));
const base = { "project.json": '{"title":"Faro","app":"nonpaper"}', "manuscript/01-molo.md": "La bora.", "media/foto.png": "PNG" };

describe("automatic backups", () => {
  it("zips the whole project when it opens, and not again if nothing changed", async () => {
    const p = project(base);
    const { store, files } = memStore();
    const name = await backupIfDue(p.list, store, { keep: 10, opening: true, now: at(1) });
    const zip = unzipSync(files.get(name!)!);
    expect(Object.keys(zip).sort()).toEqual(["manuscript/01-molo.md", "media/foto.png", "project.json"]);
    expect(dec(zip["manuscript/01-molo.md"])).toBe("La bora.");
    expect(await backupIfDue(p.list, store, { keep: 10, opening: true, now: at(9) })).toBeNull();
  });

  it("waits some hours between two backups while the writer works", async () => {
    const p = project(base);
    const { store } = memStore();
    await backupIfDue(p.list, store, { keep: 10, opening: true, now: at(1) });
    p.set("manuscript/01-molo.md", "La bora tornò.");
    expect(await backupIfDue(p.list, store, { keep: 10, now: at(3) })).toBeNull();
    expect(await backupIfDue(p.list, store, { keep: 10, now: at(6) })).not.toBeNull();
    const list = await listBackups(store);
    expect(list.map((b) => b.at.getUTCHours())).toEqual([6, 1]);
  });

  it("keeps the newest, and makes none when turned off", async () => {
    const p = project(base);
    const { store } = memStore();
    for (let h = 1; h <= 5; h++) {
      p.set("manuscript/01-molo.md", `Stesura ${h}`);
      await backupIfDue(p.list, store, { keep: 3, opening: true, now: at(h) });
    }
    expect((await listBackups(store)).map((b) => b.at.getUTCHours())).toEqual([5, 4, 3]);
    p.set("manuscript/01-molo.md", "Altra");
    expect(await backupIfDue(p.list, store, { keep: 0, opening: true, now: at(20) })).toBeNull();
    expect(await listBackups(store)).toHaveLength(3);
  });

  it("reads the texts again when a save goes through meanwhile", async () => {
    const p = project(base);
    const { store, files } = memStore();
    let calls = 0;
    const list = async () => {
      // A scene renamed while the first reading was going on.
      if (++calls === 2) {
        p.remove("manuscript/01-molo.md");
        p.set("manuscript/01-porto.md", "Il porto.");
      }
      return p.list();
    };
    const name = await backupIfDue(list, store, { keep: 10, opening: true, now: at(1) });
    const zip = unzipSync(files.get(name!)!);
    expect(zip["manuscript/01-molo.md"]).toBeUndefined();
    expect(dec(zip["manuscript/01-porto.md"])).toBe("Il porto.");
  });

  it("leaves out what does not fit, and says so", async () => {
    const p = project({ ...base, "media/video.mp4": "x".repeat(500) });
    const { store, files } = memStore();
    const name = await backupIfDue(p.list, store, { keep: 10, opening: true, now: at(1), maxBytes: 200 });
    expect((await listBackups(store))[0].partial).toBe(true);
    const zip = unzipSync(files.get(name!)!);
    expect(zip["media/video.mp4"]).toBeUndefined();
    expect(zip["media/foto.png"]).toBeDefined();
  });

  it("opens as a new project, never over one", async () => {
    const p = project(base);
    const { store } = memStore();
    const name = (await backupIfDue(p.list, store, { keep: 10, opening: true, now: at(1) }))!;
    const out = new Map<string, string>();
    const dir = (prefix: string): FileSystemDirectoryHandle =>
      ({
        name: "copy.non",
        getDirectoryHandle: async (n: string) => dir(`${prefix}${n}/`),
        getFileHandle: async (n: string, o?: { create?: boolean }) => {
          if (!o?.create && !out.has(prefix + n)) throw new Error("not found");
          return { createWritable: async () => ({ write: async (b: Blob) => void out.set(prefix + n, await b.text()), close: async () => undefined }) };
        },
      }) as unknown as FileSystemDirectoryHandle;
    await restoreBackup(await store.read(name), dir(""), "Faro (copia)");
    expect(out.get("manuscript/01-molo.md")).toBe("La bora.");
    expect(JSON.parse(out.get("project.json")!)).toEqual({ title: "Faro (copia)", app: "nonpaper" });
    await expect(restoreBackup(await store.read(name), dir(""), "Altro")).rejects.toBeInstanceOf(FolderNotEmptyError);
  });
});
