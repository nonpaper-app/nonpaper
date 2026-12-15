// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import itJson from "../i18n/locales/it.json";
import type { BinderNode, Section } from "../data/sample";
import { emptyTimeline } from "../timeline/types";
import { CopyError, copyToProject } from "./copyTo";
import { announce, loadProject, newSaveState, saveProject, type ProjectData } from "./format";
import { asFolder, MemoryFolder } from "./memoryFolder";
import { flattenNodes } from "./pieces";
import { builtinTemplate, builtinTemplates, fromTemplate, makeTemplate, readTemplate, templateFile, type BuiltinText } from "./templates";

const ids = ["manuscript", "research", "characters", "places", "maps", "drawings"] as const;
const project = (nodes: Partial<Record<(typeof ids)[number], BinderNode[]>>, more: Partial<ProjectData> = {}): ProjectData => ({
  title: "Prova",
  kind: "novel",
  settings: { storyYear: 1923, dailyGoal: 500, manuscriptLanguage: "it", dictionary: "" },
  sections: ids.map((id): Section => ({ id, nodes: nodes[id] ?? [] })),
  docs: {}, notes: {}, postits: {}, timeline: emptyTimeline(), drawings: {}, conceptMaps: {}, highlights: {}, storyboards: {}, media: {}, versions: {}, aiLog: [], submissions: [],
  ...more,
});
const ours = () =>
  project(
    {
      manuscript: [
        { id: "ch-1", kind: "folder", title: "Uno", children: [{ id: "sc-1", kind: "scene", title: "La bora", status: "mine", label: "l1", keywords: ["k1"], plotlines: ["pl"], related: ["pc-1", "sc-9"], placeId: "pl-1", fields: { f1: "ieri" }, synopsis: "Vento" }] },
        { id: "sc-9", kind: "scene", title: "Fuori" },
      ],
      characters: [{ id: "pc-1", kind: "character", title: "Ada" }],
      research: [{ id: "md-1", kind: "media", title: "Foto", mime: "image/png" }],
    },
    {
      docs: { "sc-1": '<p>Soffia. <img src="data:image/png;base64,iVBORw0KGgo="></p>', "sc-9": "<p>No.</p>", "pc-1": "<p>Alta.</p>" },
      notes: { "sc-1": "ricorda" },
      postits: { "sc-1": [{ id: "ps-1", text: "ciao", color: "yellow" }] as never },
      media: { "md-1": new Blob(["foto"], { type: "image/png" }) },
      settings: {
        storyYear: 1923, dailyGoal: 500, manuscriptLanguage: "it", dictionary: "",
        statuses: [{ id: "todo", name: "", color: "#111111" }, { id: "mine", name: "Da limare", color: "#222222" }],
        labels: [{ id: "l1", name: "Rosso", color: "#ff0000" }],
        keywords: [{ id: "k1", name: "mare", color: "#0000ff" }],
        fields: [{ id: "f1", name: "Quando", type: "text" }],
      },
    },
  );
const theirs = () =>
  project(
    { manuscript: [{ id: "sc-1", kind: "scene", title: "La bora" }], characters: [{ id: "pc-1", kind: "character", title: "Ada" }] },
    { docs: { "sc-1": "<p>Altro testo.</p>", "pc-1": "<p>Un'altra Ada.</p>" }, notes: { "sc-1": "loro" }, settings: { storyYear: 2000, dailyGoal: 300, manuscriptLanguage: "it", dictionary: "", labels: [{ id: "l1", name: "Blu", color: "#0000ff" }, { id: "l2", name: "rosso", color: "#ee0000" }] } },
  );
const stored = async (p: ProjectData) => {
  const dir = new MemoryFolder("altro.non");
  await saveProject(asFolder(dir), p, newSaveState());
  return dir;
};
const texts = async (d: MemoryFolder) => Object.fromEntries(await Promise.all([...d.files()].map(async ([p, b]) => [p, await b.text()] as const)));
const no = () => false;

describe("copying items to another project", () => {
  it("adds them with texts, notes and media, and leaves every file that was there as it was", async () => {
    const dir = await stored(theirs());
    const before = await texts(dir);
    const r = await copyToProject(asFolder(dir), ours(), ["ch-1", "sc-1", "pc-1", "md-1"], no);
    expect(r).toEqual({ title: "Prova", count: 3 });
    const after = await texts(dir);
    for (const [path, was] of Object.entries(before)) if (!["project.json", "notebook.json", "boards.json", "versions.json"].includes(path)) expect(after[path], path).toBe(was);

    const { data } = await loadProject(asFolder(dir));
    const all = flattenNodes(data.sections.flatMap((s) => s.nodes));
    expect(new Set(all.map((n) => n.id)).size).toBe(all.length);
    expect(data.docs["sc-1"]).toContain("Altro testo.");
    expect(data.notes["sc-1"]).toBe("loro");
    const scene = all.find((n) => n.synopsis === "Vento")!;
    const ada = all.filter((n) => n.title === "Ada").at(-1)!;
    expect(data.docs[scene.id]).toContain("Soffia.");
    expect(data.docs[scene.id]).toContain("data:image/png");
    expect(data.notes[scene.id]).toBe("ricorda");
    expect(data.postits[scene.id][0].text).toBe("ciao");
    expect(data.docs[ada.id]).toContain("Alta.");
    // Links only to what came along; the plotlines and the place stayed.
    expect(scene.related).toEqual([ada.id]);
    expect(scene.placeId).toBeUndefined();
    expect(scene.plotlines).toBeUndefined();
    // Labels meet by name, whatever their id; the missing ones are added.
    expect(scene.label).toBe("l2");
    expect(data.settings.labels).toHaveLength(2);
    expect(data.settings.statuses?.find((s) => s.id === scene.status)?.name).toBe("Da limare");
    expect(data.settings.keywords?.find((k) => k.id === scene.keywords![0])?.name).toBe("mare");
    expect(data.settings.fields).toEqual([{ id: "f1", name: "Quando", type: "text" }]);
    const photo = all.find((n) => n.title === "Foto")!;
    expect(await data.media[photo.id].text()).toBe("foto");
    expect(all.some((n) => n.title === "Fuori")).toBe(false);
  });
  it("can be done twice, under other names", async () => {
    const dir = await stored(theirs());
    await copyToProject(asFolder(dir), ours(), ["sc-1", "md-1"], no);
    await copyToProject(asFolder(dir), ours(), ["sc-1", "md-1"], no);
    const { data } = await loadProject(asFolder(dir));
    const copies = flattenNodes(data.sections[0].nodes).filter((n) => n.synopsis === "Vento");
    expect(copies).toHaveLength(2);
    for (const c of copies) expect(data.docs[c.id]).toContain("Soffia.");
    expect(Object.keys(data.media)).toHaveLength(2);
  });
  it("turns a script's paragraphs into a book's, and the other way round", async () => {
    const script = { ...ours(), kind: "screenplay" as const, docs: { "sc-9": '<p data-sp="heading">INT. CASA</p><p data-sp="action">Buio.</p>' } };
    const dir = await stored(theirs());
    await copyToProject(asFolder(dir), script, ["sc-9"], no);
    const book = (await loadProject(asFolder(dir))).data;
    expect(book.docs[book.sections[0].nodes.at(-1)!.id]).not.toContain("data-sp");
    const film = await stored(project({ manuscript: [{ id: "a", kind: "scene", title: "A" }] }, { kind: "screenplay", docs: { a: '<p data-sp="action">x</p>' } }));
    await copyToProject(asFolder(film), ours(), ["sc-9"], no);
    const back = (await loadProject(asFolder(film))).data;
    expect(back.docs[back.sections[0].nodes.at(-1)!.id]).toContain('data-sp="action"');
  });
  it("refuses the same project, one that is open, one from a newer version and one that changes meanwhile, writing nothing", async () => {
    const why = async (dir: MemoryFolder, same = no as () => boolean) => {
      const before = await texts(dir);
      const e = await copyToProject(asFolder(dir), ours(), ["sc-1"], same).then(() => null, (x) => x);
      expect(e).toBeInstanceOf(CopyError);
      return { why: (e as CopyError).why, before, after: await texts(dir) };
    };
    const same = await why(await stored(theirs()), () => true);
    expect(same.why).toBe("same");
    const open = await stored(theirs());
    await announce(asFolder(open), { id: "altro", name: "Altro" });
    const r = await why(open);
    expect(r.why).toBe("open");
    expect(r.after).toEqual(r.before);

    const newer = await stored(theirs());
    const file = await newer.getFileHandle("project.json");
    file.data = new Blob([(await file.data.text()).replace(/"version": \d+/, '"version": 99')]);
    expect((await why(newer)).why).toBe("newer");

    // Another program writes the index while the copies are being written.
    const busy = await stored(theirs());
    const index = await busy.getFileHandle("project.json");
    const manuscript = await busy.getDirectoryHandle("manuscript");
    const get = manuscript.getFileHandle.bind(manuscript);
    manuscript.getFileHandle = async (name, o) => {
      if (o?.create) index.data = new Blob([(await index.data.text()).replace('"Prova"', '"Cambiato"')]);
      return get(name, o);
    };
    const c = await why(busy);
    expect(c.why).toBe("changed");
    expect(Object.keys(c.after).sort()).toEqual(Object.keys(c.before).sort());
    expect(c.after["project.json"]).toContain("Cambiato");
  });
});

describe("project templates", () => {
  const base = { storyYear: 2026, dailyGoal: 500, manuscriptLanguage: "it" as const, dictionary: "" };
  it("keeps the shape and leaves the texts out unless the writer wants them", () => {
    const bare = makeTemplate(ours(), "T", { scenes: false, sheets: false });
    expect(JSON.stringify(bare)).not.toMatch(/Soffia|Alta|ricorda/);
    expect(flattenNodes(bare.sections.flatMap((s) => s.nodes)).map((n) => n.title)).toEqual(["Uno", "La bora", "Fuori", "Ada"]);
    const p = fromTemplate(bare, "Nuovo", base, "Prima");
    const scene = flattenNodes(p.sections[0].nodes).find((n) => n.title === "La bora")!;
    expect(scene.id).not.toBe("sc-1");
    expect(scene).toMatchObject({ synopsis: "Vento", label: "l1", status: "todo" });
    expect(p.settings.labels?.[0].name).toBe("Rosso");
    expect(p.settings.history).toBeUndefined();
    const full = fromTemplate(makeTemplate(ours(), "T", { scenes: true, sheets: true }), "Nuovo", base, "Prima");
    expect(Object.values(full.docs).join()).toMatch(/Soffia.*Alta/s);
    expect(Object.keys(full.media)).toHaveLength(1);
  });
  it("travels as a file, and a file cannot bring paths or odd addresses in", async () => {
    const tpl = makeTemplate(ours(), "T", { scenes: true, sheets: true });
    const back = (await readTemplate(await templateFile(tpl)))!;
    expect(back.sections).toEqual(tpl.sections);
    expect(await back.content.media["md-1"].text()).toBe("foto");
    const bad = JSON.parse(await templateFile(tpl));
    bad.sections[1].nodes = [{ id: "x", kind: "media", title: "x", src: "http://a/", url: "javascript:alert(1)", outside: { name: "x", path: "/etc/passwd" } }];
    expect((await readTemplate(JSON.stringify(bad)))!.sections[1].nodes[0]).toEqual({ id: "x", kind: "media", title: "x" });
    expect(await readTemplate("{}")).toBeNull();
    expect(await readTemplate("no")).toBeNull();
  });
  it("has built-in ones in both languages, with the same shape and only questions on the cards", () => {
    for (const id of builtinTemplates) {
      const both = [itJson, en].map((l) => builtinTemplate(id, l.templates.builtin[id] as BuiltinText));
      const shape = (t: (typeof both)[number]) => t.sections.map((s) => flattenNodes(s.nodes).map((n) => n.kind));
      expect(shape(both[0]), id).toEqual(shape(both[1]));
      for (const t of both) {
        for (const n of flattenNodes(t.sections.flatMap((s) => s.nodes))) if (n.synopsis) expect(n.synopsis, n.title).toMatch(/\?$/);
        const p = fromTemplate(t, "Nuovo", base, "Prima");
        expect(flattenNodes(p.sections[0].nodes).some((n) => n.kind === "scene")).toBe(true);
      }
    }
  });
});

it("a link to an outside file writes no file and comes back as it was", async () => {
  const outside = { name: "Contratto.pdf", path: "/Users/x/Contratto.pdf" };
  const dir = await stored(project({ manuscript: [{ id: "a", kind: "scene", title: "A" }], research: [{ id: "o", kind: "media", title: "Contratto", outside }] }, { docs: { a: "<p>x</p>" } }));
  expect([...dir.files().keys()].some((f) => f.startsWith("media/"))).toBe(false);
  expect((await loadProject(asFolder(dir))).data.sections.find((s) => s.id === "research")!.nodes[0].outside).toEqual(outside);
});
