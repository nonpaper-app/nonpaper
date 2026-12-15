// @vitest-environment happy-dom
/**
 * The `.non` format must never lose the writer's work: save, open and save again,
 * rename, move and delete, all on an in-memory folder that behaves like the File System Access API.
 */
import { describe, expect, it } from "vitest";
import { announce, conflictHtml, htmlToMarkdown, markdownToHtml, externalChanges, leave, loadProject, newSaveState, NotAProjectError, othersHere, saveProject, type ProjectData } from "./format";
import {
  initialConceptMaps,
  initialDocs,
  initialNotes,
  initialPostits,
  initialSections,
  projectTitle,
  sampleDrawings,
  sampleTimeline,
  type BinderNode,
  type Section,
} from "../data/sample";
import { screenplayAllDocs, screenplaySections, scriptSamples } from "../data/sampleScreenplay";
import { sampleStoryboards } from "../data/sampleStoryboard";
import { coverDefault } from "../cover/design";

/* ---------- An in-memory folder ---------- */

class MemFile {
  constructor(
    public name: string,
    public data: Blob = new Blob([]),
  ) {}
  async getFile() {
    return new File([this.data], this.name, { type: this.data.type });
  }
  async createWritable() {
    const chunks: BlobPart[] = [];
    return {
      write: async (d: string | Blob) => void chunks.push(d),
      close: async () => void (this.data = new Blob(chunks)),
    };
  }
}

class MemDir {
  readonly kind = "directory";
  entries = new Map<string, MemDir | MemFile>();
  constructor(public name = "Il guardiano del faro.non") {}
  async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e) {
      if (!opts?.create) throw new DOMException(name, "NotFoundError");
      e = new MemDir(name);
      this.entries.set(name, e);
    }
    if (!(e instanceof MemDir)) throw new DOMException(name, "TypeMismatchError");
    return e;
  }
  async getFileHandle(name: string, opts?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e) {
      if (!opts?.create) throw new DOMException(name, "NotFoundError");
      e = new MemFile(name);
      this.entries.set(name, e);
    }
    if (!(e instanceof MemFile)) throw new DOMException(name, "TypeMismatchError");
    return e;
  }
  async removeEntry(name: string) {
    const e = this.entries.get(name);
    if (!e) throw new DOMException(name, "NotFoundError");
    // As on disk: a folder that is not empty is not removed.
    if (e instanceof MemDir && e.entries.size) throw new DOMException(name, "InvalidModificationError");
    this.entries.delete(name);
  }
  /** The folder at a path, for tests that change files behind the app's back. */
  async at(path: string) {
    let d: MemDir = this;
    for (const part of path.split("/")) d = await d.getDirectoryHandle(part);
    return d;
  }
  async *keys() {
    yield* this.entries.keys();
  }
  /** Every file and folder, as paths; folders end with "/". */
  list(base = ""): string[] {
    return [...this.entries].flatMap(([name, e]) =>
      e instanceof MemDir ? [`${base}${name}/`, ...e.list(`${base}${name}/`)] : [`${base}${name}`],
    );
  }
  async read(path: string) {
    let d: MemDir = this;
    const parts = path.split("/");
    const name = parts.pop()!;
    for (const p of parts) d = d.entries.get(p) as MemDir;
    return (d.entries.get(name) as MemFile).data.text();
  }
  /** Path → content of every file. */
  async snapshot() {
    const out: Record<string, string> = {};
    for (const p of this.list()) if (!p.endsWith("/")) out[p] = await this.read(p);
    return out;
  }
}

const asRoot = (d: MemDir) => d as unknown as FileSystemDirectoryHandle;

// Node has no FileReader: the format uses it to turn storyboard photos back into data URLs.
globalThis.FileReader ??= class {
  result: string | null = null;
  error = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(b: Blob) {
    void b.arrayBuffer().then((buf) => {
      this.result = `data:${b.type};base64,${Buffer.from(buf).toString("base64")}`;
      this.onload?.();
    });
  }
} as unknown as typeof FileReader;

/* ---------- Projects ---------- */

const clone = <T,>(x: T): T => structuredClone(x);

const novel = (): ProjectData => ({
  title: projectTitle,
  kind: "novel",
  settings: { storyYear: 1923, dailyGoal: 1000, manuscriptLanguage: "it", dictionary: "Katerina\nBora" },
  sections: clone(initialSections),
  docs: { ...initialDocs },
  notes: { ...initialNotes },
  postits: clone(initialPostits),
  drawings: clone(sampleDrawings),
  conceptMaps: clone(initialConceptMaps),
  highlights: {},
  storyboards: {},
  media: {},
  timeline: clone(sampleTimeline),
  versions: {},
  aiLog: [],
  submissions: [],
});

const screenplay = (): ProjectData => ({
  ...novel(),
  kind: "screenplay",
  sections: clone(screenplaySections),
  docs: { ...screenplayAllDocs },
  storyboards: clone(sampleStoryboards),
});

/** The text a reader sees, without tags, entities or spacing differences. */
const visible = (html: string) =>
  html
    .replace(/<\/(p|h\d|li|blockquote)>|<br\s*\/?>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const edit = (p: ProjectData, id: string, patch: Partial<BinderNode>): ProjectData => {
  const walk = (list: BinderNode[]): BinderNode[] =>
    list.map((n) => (n.id === id ? { ...n, ...patch } : n.children ? { ...n, children: walk(n.children) } : n));
  return { ...p, sections: p.sections.map((s) => ({ ...s, nodes: walk(s.nodes) })) };
};
const remove = (p: ProjectData, id: string): ProjectData => {
  const walk = (list: BinderNode[]): BinderNode[] =>
    list.filter((n) => n.id !== id).map((n) => (n.children ? { ...n, children: walk(n.children) } : n));
  return { ...p, sections: p.sections.map((s) => ({ ...s, nodes: walk(s.nodes) })) };
};
const section = (p: ProjectData, id: Section["id"]) => p.sections.find((s) => s.id === id)!;

/** Saves `before`, then `after` into the same folder: the folder must end up exactly like a fresh save of `after`. */
async function expectSameAsFresh(before: ProjectData, after: ProjectData) {
  const dir = new MemDir();
  const state = newSaveState();
  await saveProject(asRoot(dir), before, state);
  await saveProject(asRoot(dir), after, state);
  const fresh = new MemDir();
  await saveProject(asRoot(fresh), after, newSaveState());
  expect(dir.list().sort()).toEqual(fresh.list().sort());
  expect(await dir.snapshot()).toEqual(await fresh.snapshot());
}

/* ---------- Tests ---------- */

describe("the .non format", () => {
  it("keeps scene versions, the AI log and submissions", async () => {
    const p: ProjectData = {
      ...novel(),
      settings: { ...novel().settings, tics: "improvvisamente", advisorReadsProject: true, drawer: { since: "2026-12-01", until: "2026-12-15" } },
      versions: { "sc-molo": [{ id: "v1", at: "2026-12-10T10:00:00.000Z", label: "prima", html: "<p>La bora <em>arrivò</em>.</p>" }] },
      aiLog: [{ id: "ai-1", at: "2026-12-10T10:00:00.000Z", role: "proofreader", by: "gemma4:12b", what: "qual'è → qual è", outcome: "accepted", chars: 6 }],
      submissions: [{ id: "s1", to: "Adelphi", kind: "publisher", what: "manoscritto", sent: "2026-11-02", status: "waiting" }],
    };
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    const { data } = await loadProject(asRoot(dir));
    expect(data.settings).toEqual(p.settings);
    expect(data.aiLog).toEqual(p.aiLog);
    expect(data.submissions).toEqual(p.submissions);
    expect(data.versions["sc-molo"][0].label).toBe("prima");
    expect(visible(data.versions["sc-molo"][0].html)).toBe("La bora arrivò.");
  });

  it("opens the sample novel as it was saved", async () => {
    const p = novel();
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    const { data } = await loadProject(asRoot(dir));

    expect(data.title).toBe(p.title);
    expect(data.kind).toBe("novel");
    expect(data.settings).toEqual(p.settings);
    expect(data.sections).toEqual(p.sections);
    expect(data.notes).toEqual(p.notes);
    expect(data.postits).toEqual(p.postits);
    expect(data.timeline).toEqual(p.timeline);
    expect(data.conceptMaps).toEqual(p.conceptMaps);
    expect(data.drawings).toEqual(p.drawings);
    for (const [id, html] of Object.entries(p.docs)) {
      // Only documents that are binder items are saved; the others belong to nothing.
      if (!data.docs[id] && !html) continue;
      expect(visible(data.docs[id] ?? ""), id).toBe(visible(html));
    }
  });

  it("keeps scene dates and plotlines, also in the Markdown front matter", async () => {
    const dir = new MemDir();
    await saveProject(asRoot(dir), novel(), newSaveState());
    const md = await dir.read("manuscript/01-parte-prima-la-bora/01-capitolo-1/01-il-molo.md");
    expect(md).toMatch(/^---\ntitle: "Il molo"\nstatus: revision\n/);
    expect(md).toContain("when: 1923-02-14T06:10\n");
    const { data } = await loadProject(asRoot(dir));
    const molo = data.sections[0].nodes[0].children![0].children![0];
    expect(molo.when).toBe("1923-02-14T06:10");
    expect(molo.plotlines).toEqual(["pt-caterina", "pt-bruno"]);
  });

  it("keeps the text of a folder before what it holds, and its file goes when the text does", async () => {
    const root = new MemDir();
    const p = novel();
    const part = p.sections[0].nodes[0];
    part.icon = "ship";
    part.fields = { pov: "Caterina" };
    p.docs[part.id] = "<p>Trieste, 1923.</p>";
    const state = newSaveState();
    await saveProject(asRoot(root), p, state);
    const paths = root.list();
    expect(paths).toContain("manuscript/01-parte-prima-la-bora/00-text.md");
    const { data: back } = await loadProject(asRoot(root));
    expect(back.docs[part.id].trim()).toBe("<p>Trieste, 1923.</p>");
    expect(back.sections[0].nodes[0]).toMatchObject({ kind: "folder", icon: "ship", fields: { pov: "Caterina" } });
    expect(back.sections[0].nodes[0].children).toHaveLength(part.children!.length);
    p.docs[part.id] = "<p></p>";
    await saveProject(asRoot(root), p, state);
    expect(root.list()).not.toContain("manuscript/01-parte-prima-la-bora/00-text.md");
  });

  it("writes the same files when a project is opened and saved again", async () => {
    for (const make of [novel, screenplay]) {
      const first = new MemDir();
      await saveProject(asRoot(first), make(), newSaveState());
      const { data, state } = await loadProject(asRoot(first));
      const before = await first.snapshot();
      await saveProject(asRoot(first), data, state);
      expect(await first.snapshot()).toEqual(before);
    }
  });

  it("opens the sample screenplay with its storyboards and the whole script", async () => {
    const p = screenplay();
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    expect(dir.list()).toContain("script.fountain");
    expect(await dir.read("script.fountain")).toMatch(/^Title: Il guardiano del faro\n/);
    const { data } = await loadProject(asRoot(dir));
    expect(data.kind).toBe("screenplay");
    expect(data.sections).toEqual(p.sections);
    expect(data.storyboards).toEqual(p.storyboards);
    for (const id of Object.keys(p.storyboards)) expect(visible(data.docs[id])).toBe(visible(p.docs[id]));
  });

  it("opens plays, monologues and comics as they were saved, empty panels included", async () => {
    for (const s of Object.values(scriptSamples)) {
      const p: ProjectData = { ...novel(), title: s.title, kind: "screenplay", settings: { ...novel().settings, ...s.settings }, sections: clone(s.sections), docs: { ...s.docs } };
      if (s.settings.scriptFormat === "comic") p.docs["cx-2"] += '<p data-sp="panel"></p><p data-sp="panel">Ultima.</p>';
      const dir = new MemDir();
      await saveProject(asRoot(dir), p, newSaveState());
      const { data } = await loadProject(asRoot(dir));
      expect(data.settings).toMatchObject(s.settings);
      for (const id of Object.keys(s.docs)) {
        expect(visible(data.docs[id])).toBe(visible(p.docs[id]));
        expect([...data.docs[id].matchAll(/data-sp="(\w+)"/g)].map((m) => m[1])).toEqual([...p.docs[id].matchAll(/data-sp="(\w+)"/g)].map((m) => m[1]));
      }
    }
  });

  it("keeps an essay's footnotes, citations and cited works through save and open", async () => {
    const p: ProjectData = {
      ...novel(),
      kind: "essay",
      settings: { ...novel().settings, references: { K1: { title: "Venti", citation: "Rossi, Venti, 12.", bib: "Rossi, Mario. Venti. 2020." } } },
    };
    const id = Object.keys(p.docs).find((k) => p.sections[0].nodes.length && k in p.docs)!;
    p.docs[id] =
      '<p>La bora<sup data-note="Vento di nord-est [catabatico]."></sup> ferma la città, <span data-cite="K2">(Bianchi 2019)</span>.</p>' +
      '<p>Il faro<sup data-note="Rossi, Venti, 12." data-cite="K1"></sup> è spento<sup data-note="Lo dice Bruno."></sup>.</p>';
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    const md = dir.list().filter((f) => f.endsWith(".md")).map((f) => f);
    const file = await Promise.all(md.map((f) => dir.read(f)));
    // Plain notes are Pandoc's ^[text], readable anywhere.
    expect(file.some((t) => String(t).includes("è spento^[Lo dice Bruno.]"))).toBe(true);
    const { data } = await loadProject(asRoot(dir));
    expect(data.kind).toBe("essay");
    expect(data.settings.references).toEqual(p.settings.references);
    const html = data.docs[id];
    expect(html).toContain('data-note="Vento di nord-est [catabatico]."');
    expect(html).toContain('data-note="Rossi, Venti, 12." data-cite="K1"');
    expect(html).toContain('data-note="Lo dice Bruno."');
    expect(html).toContain('<span data-cite="K2">(Bianchi 2019)</span>');
  });

  it("keeps paragraph ids, dual cues and revision colours of a screenplay through save and open", async () => {
    const p = screenplay();
    const id = Object.keys(p.storyboards)[0];
    p.docs[id] =
      '<p data-sp="heading" data-pid="h1">EST. MOLO - ALBA</p>' +
      '<p data-sp="character" data-pid="c1">CATERINA</p><p data-sp="dialogue" data-pid="d1">Il vaporetto per Muggia?</p>' +
      '<p data-sp="character" data-pid="c2" data-dual="true">BRUNO</p>' +
      '<p data-sp="dialogue" data-pid="d2">Oggi no.<span data-rev="blue"> Li ho contati.</span></p>';
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    expect(dir.list().some((f) => f.endsWith(".marks.json"))).toBe(true);
    const { data } = await loadProject(asRoot(dir));
    const html = data.docs[id];
    for (const pid of ["h1", "c1", "d1", "c2", "d2"]) expect(html).toContain(`data-pid="${pid}"`);
    expect(html).toContain('data-dual="true"');
    expect(html).toMatch(/<span data-rev="blue">\s?Li ho contati\.<\/span>/);
  });

  it("keeps storyboard photos as image files", async () => {
    const p = screenplay();
    const scene = Object.keys(p.storyboards)[0];
    const photo = `data:image/png;base64,${Buffer.from("not really a png").toString("base64")}`;
    p.storyboards[scene] = [{ ...p.storyboards[scene][0], photo }];
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    const file = dir.list().find((f) => f.startsWith("media/storyboard/") && f.endsWith(".png"));
    expect(file).toBeTruthy();
    expect(await dir.read(file!)).toBe("not really a png");
    const { data } = await loadProject(asRoot(dir));
    expect(data.storyboards[scene][0].photo).toBe(photo);

    // Without the photo, the image file goes.
    p.storyboards[scene] = [{ ...p.storyboards[scene][0], photo: undefined }];
    await saveProject(asRoot(dir), p, state);
    expect(dir.list().some((f) => f.endsWith(".png"))).toBe(false);
  });

  it("keeps the cover picture as an image file, and its design in project.json", async () => {
    const p = novel();
    const art = `data:image/jpeg;base64,${Buffer.from("not really a jpeg").toString("base64")}`;
    p.settings = { ...p.settings, cover: { ...coverDefault, blurb: "Trieste, 1923.", art: { src: art, source: "ai", by: "flux-2-pro", prompt: "a lighthouse" } } };
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    expect(await dir.read("media/cover/art.jpg")).toBe("not really a jpeg");
    expect(JSON.parse(await dir.read("project.json")).settings.cover.art.src).toBe("media/cover/art.jpg");
    const { data } = await loadProject(asRoot(dir));
    expect(data.settings.cover?.art).toEqual({ src: art, source: "ai", by: "flux-2-pro", prompt: "a lighthouse" });
    expect(data.settings.cover?.blurb).toBe("Trieste, 1923.");

    // A PNG replaces the JPEG: the old file goes.
    const png = `data:image/png;base64,${Buffer.from("a png now").toString("base64")}`;
    p.settings = { ...p.settings, cover: { ...p.settings.cover!, art: { src: png, source: "upload" } } };
    await saveProject(asRoot(dir), p, state);
    expect(dir.list().filter((f) => f.startsWith("media/cover/") && !f.endsWith("/"))).toEqual(["media/cover/art.png"]);
  });

  it("keeps the offline map of the places in the project, and drops it when taken away", async () => {
    const p = novel();
    const area = { bounds: { west: 13.73, south: 45.62, east: 13.8, north: 45.67 }, build: "20261212", at: "2026-12-12T15:34:25.407Z", tiles: 98, bytes: 9 };
    p.settings = { ...p.settings, mapArea: area };
    p.atlasTiles = new Blob(["PMTiles\u0003x"]);
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    expect(await dir.read("atlas/places.pmtiles")).toBe("PMTiles\u0003x");
    expect(JSON.parse(await dir.read("project.json")).settings.mapArea).toEqual(area);
    const { data } = await loadProject(asRoot(dir));
    expect(data.settings.mapArea).toEqual(area);
    expect(await data.atlasTiles!.text()).toBe("PMTiles\u0003x");

    // Saved again unchanged: the tiles are not rewritten.
    const atlas = await dir.at("atlas");
    const before = (atlas as unknown as { entries: Map<string, MemFile> }).entries.get("places.pmtiles")!.data;
    await saveProject(asRoot(dir), { ...p }, state);
    expect((atlas as unknown as { entries: Map<string, MemFile> }).entries.get("places.pmtiles")!.data).toBe(before);

    // Taken away: the file goes, and so does the description.
    await saveProject(asRoot(dir), { ...p, atlasTiles: undefined, settings: { ...p.settings, mapArea: undefined } }, state);
    expect(dir.list().some((f) => f.startsWith("atlas/places"))).toBe(false);
    expect(JSON.parse(await dir.read("project.json")).settings.mapArea).toBeUndefined();
  });

  it("keeps PDFs and their highlights, and moves them with a rename", async () => {
    const p = novel();
    section(p, "research").nodes.push({ id: "md-1", title: "Giornale 1923", kind: "media", mime: "application/pdf" });
    p.media["md-1"] = new Blob(["%PDF-1.4 sample"], { type: "application/pdf" });
    p.highlights["md-1"] = [{ id: "hl-1", page: 1, text: "bora", rects: [] } as unknown as ProjectData["highlights"][string][number]];
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    expect(dir.list()).toEqual(expect.arrayContaining(["media/02-giornale-1923.pdf", "media/02-giornale-1923.highlights.json"]));
    const { data } = await loadProject(asRoot(dir));
    expect(await data.media["md-1"].text()).toBe("%PDF-1.4 sample");
    expect(data.highlights["md-1"]).toEqual(p.highlights["md-1"]);

    const renamed = edit(p, "md-1", { title: "Il Piccolo, febbraio 1923" });
    await saveProject(asRoot(dir), renamed, state);
    const files = dir.list();
    expect(files).toEqual(expect.arrayContaining(["media/02-il-piccolo-febbraio-1923.pdf", "media/02-il-piccolo-febbraio-1923.highlights.json"]));
    expect(files.some((f) => f.includes("giornale"))).toBe(false);
  });

  it("leaves no stray files after renaming, moving or deleting", async () => {
    const p = novel();
    await expectSameAsFresh(p, edit(p, "sc-molo", { title: "Il molo Audace" }));
    await expectSameAsFresh(p, edit(p, "ch-1", { title: "Il mattino" }));
    await expectSameAsFresh(p, remove(p, "sc-tabaccheria"));
    await expectSameAsFresh(p, remove(p, "ch-2"));
    await expectSameAsFresh(p, edit(p, "dr-rive", { title: "Le Rive" }));
    await expectSameAsFresh(p, edit(p, "cm-relazioni", { title: "Relazioni" }));
    // Two scenes swapping places.
    const swapped = clone(p);
    const ch1 = section(swapped, "manuscript").nodes[0].children![0];
    ch1.children!.reverse();
    await expectSameAsFresh(p, swapped);
  });

  it("opens projects saved before the timeline existed", async () => {
    const dir = new MemDir();
    await saveProject(asRoot(dir), novel(), newSaveState());
    await dir.removeEntry("timeline.json");
    const { data } = await loadProject(asRoot(dir));
    expect(data.timeline).toEqual({ plotlines: [], whatIfs: [] });
  });

  it("reads Markdown edited in other apps, with Windows line endings too", async () => {
    const dir = new MemDir();
    await saveProject(asRoot(dir), novel(), newSaveState());
    const chapter = await dir.at("manuscript/01-parte-prima-la-bora/01-capitolo-1");
    (await chapter.getFileHandle("02-la-tabaccheria.md")).data = new Blob([
      '---\r\ntitle: "La tabaccheria"\r\nstatus: draft\r\n---\r\n\r\nCaterina apre il negozio.\r\n',
    ]);
    // An empty scene, saved by an editor that drops the last line break.
    (await chapter.getFileHandle("01-il-molo.md")).data = new Blob(['---\ntitle: "Il molo"\n---']);
    const { data } = await loadProject(asRoot(dir));
    expect(visible(data.docs["sc-tabaccheria"])).toBe("Caterina apre il negozio.");
    expect(visible(data.docs["sc-molo"])).toBe("");
  });

  it("writes media again when a deletion is undone", async () => {
    const p = novel();
    section(p, "research").nodes.push({ id: "md-1", title: "Giornale 1923", kind: "media", mime: "application/pdf" });
    p.media["md-1"] = new Blob(["%PDF-1.4 sample"], { type: "application/pdf" });
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    await saveProject(asRoot(dir), remove(p, "md-1"), state);
    expect(dir.list()).not.toContain("media/02-giornale-1923.pdf");
    await saveProject(asRoot(dir), p, state);
    expect(await dir.read("media/02-giornale-1923.pdf")).toBe("%PDF-1.4 sample");

    // The same for a storyboard photo taken away and put back.
    const sp = screenplay();
    const scene = Object.keys(sp.storyboards)[0];
    const shot = sp.storyboards[scene][0];
    const photo = `data:image/png;base64,${Buffer.from("not really a png").toString("base64")}`;
    const withPhoto = { ...sp, storyboards: { ...sp.storyboards, [scene]: [{ ...shot, photo }] } };
    const without = { ...sp, storyboards: { ...sp.storyboards, [scene]: [{ ...shot, photo: undefined }] } };
    const sdir = new MemDir();
    const sstate = newSaveState();
    await saveProject(asRoot(sdir), withPhoto, sstate);
    await saveProject(asRoot(sdir), without, sstate);
    await saveProject(asRoot(sdir), withPhoto, sstate);
    const png = sdir.list().find((f) => f.endsWith(".png"));
    expect(png && (await sdir.read(png))).toBe("not really a png");
  });

  it("removes emptied folders even if Finder left a .DS_Store or a folder is already gone", async () => {
    const p = novel();
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    await (await dir.at("manuscript/01-parte-prima-la-bora/01-capitolo-1")).getFileHandle(".DS_Store", { create: true });
    // The second chapter was deleted outside the app.
    (await dir.at("manuscript/01-parte-prima-la-bora")).entries.delete("02-capitolo-2");
    await saveProject(asRoot(dir), edit(p, "part-1", { title: "La bora" }), state);
    expect(dir.list().some((f) => f.startsWith("manuscript/01-parte-prima-la-bora"))).toBe(false);
  });

  it("refuses folders that are not Nonpaper projects", async () => {
    await expect(loadProject(asRoot(new MemDir()))).rejects.toBeInstanceOf(NotAProjectError);
    const other = new MemDir();
    const f = await other.getFileHandle("project.json", { create: true });
    f.data = new Blob([JSON.stringify({ format: "something-else" })]);
    await expect(loadProject(asRoot(other))).rejects.toBeInstanceOf(NotAProjectError);
  });

  describe("two devices sharing the folder", () => {
    const sceneId = () => initialSections[0].nodes.flatMap(function all(n): typeof n[] { return [n, ...(n.children ?? []).flatMap(all)]; }).find((n) => n.kind === "scene")!.id;

    it("writes only what changed", async () => {
      const dir = new MemDir();
      const state = newSaveState();
      const p = novel();
      await saveProject(asRoot(dir), p, state);
      const writes: string[] = [];
      const real = dir.getFileHandle.bind(dir);
      dir.getFileHandle = async (name, o) => (o?.create && writes.push(name), real(name, o));
      await saveProject(asRoot(dir), p, state);
      expect(writes).toEqual([]);
    });

    it("writes nothing when a project is opened and saved again, so two devices never echo each other", async () => {
      for (const make of [novel, screenplay]) {
        const dir = new MemDir();
        await saveProject(asRoot(dir), make(), newSaveState());
        const { data, state } = await loadProject(asRoot(dir));
        await saveProject(asRoot(dir), data, state); // the first save may tidy what another program wrote
        const again = await loadProject(asRoot(dir));
        const before = new Map(again.state.known);
        await saveProject(asRoot(dir), again.data, again.state);
        const rewritten = [...again.state.known].filter(([path, text]) => before.get(path) !== text).map(([path]) => path);
        expect(rewritten).toEqual([]);
      }
    });

    it("sees another device's change, and keeps both texts when both changed", async () => {
      const dir = new MemDir();
      const id = sceneId();
      const a = novel();
      await saveProject(asRoot(dir), a, newSaveState());
      // Device B opens the project, device A keeps writing.
      const b = await loadProject(asRoot(dir));
      const stateA = (await loadProject(asRoot(dir))).state;
      expect(await externalChanges(asRoot(dir), b.state)).toEqual([]);
      a.docs[id] = "<p>Scritto sul portatile.</p>";
      expect((await saveProject(asRoot(dir), a, stateA)).conflicts).toEqual([]);
      const changed = await externalChanges(asRoot(dir), b.state);
      expect(changed).toHaveLength(1);
      expect(changed[0]).toMatch(/\.md$/);
      // B had changed the same scene before seeing it: B's text is saved, A's is handed back.
      b.data.docs[id] = "<p>Scritto sul fisso.</p>";
      const { conflicts } = await saveProject(asRoot(dir), b.data, b.state);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].nodeId).toBe(id);
      expect(conflictHtml(conflicts[0])).toContain("Scritto sul portatile.");
      expect((await loadProject(asRoot(dir))).data.docs[id]).toContain("Scritto sul fisso.");
    });

    it("keeps the other device's file aside when it is not an item's text", async () => {
      const dir = new MemDir();
      const a = novel();
      await saveProject(asRoot(dir), a, newSaveState());
      const b = await loadProject(asRoot(dir));
      const stateA = (await loadProject(asRoot(dir))).state;
      await saveProject(asRoot(dir), { ...a, notes: { x: "dal portatile" } }, stateA);
      const { conflicts } = await saveProject(asRoot(dir), { ...b.data, notes: { x: "dal fisso" } }, b.state);
      expect(conflicts.map((c) => c.path)).toEqual(["notebook.json"]);
      expect(await dir.read(conflicts[0].keptAs!)).toContain("dal portatile");
    });

    it("tells which other devices have the project open", async () => {
      const dir = new MemDir();
      await announce(asRoot(dir), { id: "mac", name: "Mac di Anna" });
      await announce(asRoot(dir), { id: "pc", name: "PC dello studio" });
      expect((await othersHere(asRoot(dir), "mac")).map((d) => d.name)).toEqual(["PC dello studio"]);
      // Gone quiet for two minutes: closed, or asleep.
      expect(await othersHere(asRoot(dir), "mac", Date.now() + 120_000)).toEqual([]);
      await leave(asRoot(dir), "pc");
      expect(await othersHere(asRoot(dir), "mac")).toEqual([]);
    });
  });
});

describe("formatting in Markdown", () => {
  it("keeps strikethrough and underline when a scene is saved and opened again", () => {
    const html = "<p>Non <s>era</s> <u>mai</u> stato <em>così</em> <strong>solo</strong>.</p>";
    const md = htmlToMarkdown(html);
    expect(md).toBe("Non ~~era~~ <u>mai</u> stato *così* **solo**.\n");
    expect(markdownToHtml(md).trim()).toBe("<p>Non <del>era</del> <u>mai</u> stato <em>così</em> <strong>solo</strong>.</p>");
  });
});

describe("a full editor's text in the .non format", () => {
  // A 1×1 PNG.
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const html = [
    '<p style="text-align: center">* <em>Trieste</em>, 1923 *</p>',
    '<p>Una parola <mark>evidenziata</mark> e un <a href="https://it.wikipedia.org/wiki/Trieste">link</a>.</p>',
    "<ul><li><p>primo</p></li><li><p>secondo</p></li></ul>",
    "<ol><li><p>uno</p></li></ol>",
    "<blockquote><p>Una citazione.</p></blockquote>",
    `<p><img src="${png}" alt="Il molo"></p>`,
    "<table><tbody><tr><th><p>Nome</p></th><th><p>Età</p></th></tr><tr><td><p>Caterina</p></td><td><p>27</p></td></tr></tbody></table>",
  ].join("");

  it("keeps lists, tables, pictures, highlights, links and alignment, with pictures as files", async () => {
    const p = novel();
    p.docs["sc-molo"] = html;
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    const md = await dir.read("manuscript/01-parte-prima-la-bora/01-capitolo-1/01-il-molo.md");
    expect(md).toMatch(/!\[Il molo\]\(\.\.\/\.\.\/\.\.\/media\/inline\/[0-9a-z]+\.png\)/);
    expect(md).toContain("- primo");
    expect(md).toContain("<mark>evidenziata</mark>");
    expect(md).not.toContain("base64");
    const { data } = await loadProject(asRoot(dir));
    const back = new DOMParser().parseFromString(data.docs["sc-molo"], "text/html").body;
    expect(back.querySelector('p[style*="center"] em')?.textContent).toBe("Trieste");
    expect(back.querySelector("mark")?.textContent).toBe("evidenziata");
    expect(back.querySelector("a")?.getAttribute("href")).toBe("https://it.wikipedia.org/wiki/Trieste");
    expect(back.querySelectorAll("ul li")).toHaveLength(2);
    expect(back.querySelectorAll("ol li")).toHaveLength(1);
    expect(back.querySelector("blockquote")?.textContent?.trim()).toBe("Una citazione.");
    expect(back.querySelector("img")?.getAttribute("src")).toBe(png);
    expect(back.querySelector("img")?.getAttribute("alt")).toBe("Il molo");
    expect([...back.querySelectorAll("td")].map((c) => c.textContent)).toEqual(["Caterina", "27"]);
  });

  it("keeps typographic styles, fonts, sizes, colours, spacing and superscripts", async () => {
    const p = novel();
    p.settings.styles = [{ id: "letter", name: "Lettera", kind: "paragraph", italic: true, inset: 1.6 }];
    p.docs["sc-molo"] = [
      '<p data-style="letter">Cara Caterina, <span data-cstyle="smallcaps">Trieste</span>.</p>',
      '<p style="line-height: 1.5; margin-bottom: 1em">Il 1<sup>o</sup> maggio, H<sub>2</sub>O.</p>',
      '<p>Una <span style="font-family: &quot;EB Garamond&quot;; font-size: 14pt; color: #9b1c1c">parola</span> e <mark data-color="#c9f0c4" style="background-color: #c9f0c4">verde</mark>.</p>',
      "<h4>Terzo livello</h4>",
    ].join("");
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    const md = await dir.read("manuscript/01-parte-prima-la-bora/01-capitolo-1/01-il-molo.md");
    expect(md).toContain('<p data-style="letter">');
    expect(md).toContain("#### Terzo livello");
    const { data } = await loadProject(asRoot(dir));
    expect(data.settings.styles?.[0]).toMatchObject({ id: "letter", italic: true, inset: 1.6 });
    const back = new DOMParser().parseFromString(data.docs["sc-molo"], "text/html").body;
    expect(back.querySelector('p[data-style="letter"]')?.textContent).toBe("Cara Caterina, Trieste.");
    expect(back.querySelector('span[data-cstyle="smallcaps"]')?.textContent).toBe("Trieste");
    expect(back.querySelector('p[style*="line-height"]')?.getAttribute("style")).toContain("margin-bottom: 1em");
    expect(back.querySelector("sup")?.textContent).toBe("o");
    expect(back.querySelector("sub")?.textContent).toBe("2");
    const span = back.querySelector("span[style]") as HTMLElement;
    expect(span.style.fontSize).toBe("14pt");
    expect(span.style.color).toBeTruthy();
    expect(back.querySelector("mark")?.getAttribute("data-color")).toBe("#c9f0c4");
    expect(back.querySelector("h4")?.textContent).toBe("Terzo livello");
  });

  it("keeps voice notes as audio files and removes them with their note", async () => {
    const p = novel();
    const audio = "data:audio/webm;base64,GkXfo0AgQoaBAUL3gQFC8oEEQvOBCEKCQAR3ZWJtQoeBAkKFgQIYU4BnAQ==";
    p.postits = { "ch-1": [{ id: "pi-v", text: "Il vento", color: "yellow", audio, seconds: 4 }] };
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    const boards = JSON.parse(await dir.read("boards.json"));
    expect(boards["ch-1"][0].audio).toBe("media/voice/pi-v.webm");
    expect(await dir.read("media/voice/pi-v.webm")).toBeTruthy();
    const { data, state: loaded } = await loadProject(asRoot(dir));
    expect(data.postits["ch-1"][0]).toMatchObject({ text: "Il vento", seconds: 4 });
    expect(data.postits["ch-1"][0].audio).toMatch(/^data:audio\/webm;base64,/);
    data.postits["ch-1"] = [];
    await saveProject(asRoot(dir), data, loaded);
    expect(dir.list()).not.toContain("media/voice/pi-v.webm");
  });

  it("keeps the trash, labels and what stays out of the book", async () => {
    const p = novel();
    p.settings.labels = [{ id: "label-1", name: "Flashback", color: "#d9534f" }];
    const molo = p.sections[0].nodes[0].children![0].children![0];
    molo.label = "label-1";
    molo.compile = false;
    p.sections.push({ id: "trash", nodes: [{ id: "sc-old", kind: "scene", title: "Vecchia", trashedFrom: "manuscript", trashedIn: "ch-1" }] });
    p.docs["sc-old"] = "<p>Tolta ma non persa.</p>";
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    expect(dir.list().some((f) => f.startsWith("trash/"))).toBe(true);
    const { data } = await loadProject(asRoot(dir));
    expect(data.settings.labels?.[0].name).toBe("Flashback");
    const back = data.sections[0].nodes[0].children![0].children![0];
    expect(back).toMatchObject({ label: "label-1", compile: false });
    const trash = data.sections.find((s) => s.id === "trash")!;
    expect(trash.nodes[0]).toMatchObject({ title: "Vecchia", trashedFrom: "manuscript", trashedIn: "ch-1" });
    expect(data.docs["sc-old"]).toContain("Tolta ma non persa.");
  });

  it("keeps comments and annotations with the text", async () => {
    const p = novel();
    p.docs["sc-molo"] =
      '<p><span data-comment="cm-1" data-comment-text="Troppo &quot;presto&quot;?" data-color="#f2c94c">La bora</span> arrivò <span data-annotation="" data-color="#c0392b">controllare la data</span>.</p>';
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    const { data } = await loadProject(asRoot(dir));
    const back = new DOMParser().parseFromString(data.docs["sc-molo"], "text/html").body;
    const c = back.querySelector('span[data-comment="cm-1"]');
    expect(c?.textContent).toBe("La bora");
    expect(c?.getAttribute("data-comment-text")).toBe('Troppo "presto"?');
    expect(back.querySelector("span[data-annotation]")?.textContent).toBe("controllare la data");
  });

  it("keeps the marker chosen for a list", async () => {
    const p = novel();
    p.docs["sc-molo"] = [
      '<ol type="a" data-suffix=")"><li><p>Primo <em>punto</em></p></li><li><p>Secondo</p></li></ol>',
      '<ul data-marker="check"><li><p>Fatto</p></li></ul>',
      "<ol><li><p>Semplice</p></li></ol>",
    ].join("");
    const dir = new MemDir();
    await saveProject(asRoot(dir), p, newSaveState());
    const md = await dir.read("manuscript/01-parte-prima-la-bora/01-capitolo-1/01-il-molo.md");
    expect(md).toContain("1. Semplice");
    const { data } = await loadProject(asRoot(dir));
    const back = new DOMParser().parseFromString(data.docs["sc-molo"], "text/html").body;
    const ol = back.querySelector('ol[type="a"]');
    expect(ol?.getAttribute("data-suffix")).toBe(")");
    expect(ol?.querySelectorAll("li")).toHaveLength(2);
    expect(ol?.querySelector("em")?.textContent).toBe("punto");
    expect(back.querySelector('ul[data-marker="check"] li')?.textContent).toBe("Fatto");
  });

  it("removes a picture's file when no text uses it any more", async () => {
    const p = novel();
    p.docs["sc-molo"] = html;
    const dir = new MemDir();
    const state = newSaveState();
    await saveProject(asRoot(dir), p, state);
    const file = [...state.written].find((f) => f.startsWith("media/inline/"))!;
    expect(await dir.read(file)).toBeDefined();
    p.docs["sc-molo"] = "<p>Senza figure.</p>";
    await saveProject(asRoot(dir), p, state);
    expect(state.written.has(file)).toBe(false);
  });
});
