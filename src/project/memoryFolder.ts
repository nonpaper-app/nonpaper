/**
 * A folder in memory with the surface format.ts uses of the File System Access API: a project can be written
 * to it first, to take its files from there.
 */
class MemoryFile {
  readonly kind = "file";
  constructor(
    readonly name: string,
    public data: Blob = new Blob([]),
  ) {}
  async getFile() {
    return new File([this.data], this.name, { type: this.data.type });
  }
  async createWritable() {
    const chunks: BlobPart[] = [];
    return {
      write: async (d: BlobPart) => void chunks.push(d),
      close: async () => void (this.data = new Blob(chunks)),
    };
  }
}

export class MemoryFolder {
  readonly kind = "directory";
  private entries = new Map<string, MemoryFolder | MemoryFile>();
  constructor(readonly name = "project.non") {}
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e && o?.create) this.entries.set(name, (e = new MemoryFolder(name)));
    if (!(e instanceof MemoryFolder)) throw new DOMException(name, "NotFoundError");
    return e;
  }
  async getFileHandle(name: string, o?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e && o?.create) this.entries.set(name, (e = new MemoryFile(name)));
    if (!(e instanceof MemoryFile)) throw new DOMException(name, "NotFoundError");
    return e;
  }
  async removeEntry(name: string) {
    this.entries.delete(name);
  }
  async *keys() {
    yield* this.entries.keys();
  }
  /** Every file, by its path. */
  files(base = ""): Map<string, Blob> {
    const out = new Map<string, Blob>();
    for (const [name, e] of this.entries) {
      if (e instanceof MemoryFile) out.set(base + name, e.data);
      else for (const [p, b] of e.files(`${base}${name}/`)) out.set(p, b);
    }
    return out;
  }
}
export const asFolder = (m: MemoryFolder) => m as unknown as FileSystemDirectoryHandle;
