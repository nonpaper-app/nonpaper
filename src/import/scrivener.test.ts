// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { BinderNode } from "../data/sample";
import { importScrivener, NotAScrivenerProjectError, scrivFilesFromMap } from "./scrivener";

const enc = new TextEncoder();
const rtf = (body: string) => `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2819{\\fonttbl\\f0 Palatino;}\\pard ${body}}`;

const item = (uuid: string, type: string, title: string, inner = "") =>
  `<BinderItem UUID="${uuid}" Type="${type}" Created="2024-01-01 10:00:00 +0000"><Title>${title}</Title>${inner}</BinderItem>`;
const meta = (m: string) => `<MetaData>${m}</MetaData>`;
const children = (...c: string[]) => `<Children>${c.join("")}</Children>`;

const scrivx = `<?xml version="1.0" encoding="UTF-8"?>
<ScrivenerProject Version="2.0">
  <Binder>
    ${item("DRAFT", "DraftFolder", "Manoscritto", children(
      item("PART1", "Folder", "Parte prima", meta("<LabelID>1</LabelID>") + children(
        item("SC1", "Text", "Il molo", meta("<StatusID>2</StatusID><LabelID>1</LabelID><IncludeInCompile>Yes</IncludeInCompile>") + "<Keywords><KeywordID>10</KeywordID><KeywordID>11</KeywordID></Keywords>"),
        item("SC2", "Text", "Appunti", meta("<StatusID>9</StatusID><IncludeInCompile>No</IncludeInCompile>")),
      )),
      item("SC3", "Text", "Il faro &amp; la bora", meta("<StatusID>3</StatusID>")),
    ))}
    ${item("RES", "ResearchFolder", "Ricerche", children(
      item("CHARS", "Folder", "Personaggi", children(item("CAT", "Text", "Caterina"))),
      item("IMG", "Image", "Trieste", meta("<FileExtension>png</FileExtension>")),
      item("WEB", "WebArchive", "Una pagina"),
      item("NOTE", "Text", "La bora"),
    ))}
    ${item("PLACES", "Folder", "Luoghi", children(item("MOLO", "Text", "Molo Audace")))}
    ${item("TRASH", "TrashFolder", "Cestino", children(item("OLD", "Text", "Vecchia"), item("OLD2", "Text", "Vecchia 2")))}
  </Binder>
  <Collections><Collection Type="Arbitrary" ID="X"><Title>Da rivedere</Title></Collection></Collections>
  <Keywords><Keyword ID="10"><Title>Mare</Title><Color>0 0 1</Color><Children><Keyword ID="11"><Title>Bora</Title><Color>1 1 1</Color></Keyword></Children></Keyword></Keywords>
  <LabelSettings><Labels><Label ID="-1">No Label</Label><Label ID="1" Color="1.0 0.0 0.0">Trama</Label></Labels></LabelSettings>
  <StatusSettings><StatusItems><Status ID="-1">No Status</Status><Status ID="2">Prima stesura</Status><Status ID="3">Final Draft</Status><Status ID="9">Da buttare</Status></StatusItems></StatusSettings>
  <ProjectTargets><DraftTarget Type="Words" IgnoreDeadline="Yes">80000</DraftTarget><SessionTarget Type="Words">750</SessionTarget></ProjectTargets>
</ScrivenerProject>`;

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const mini = () =>
  new Map<string, Uint8Array>([
    ["Faro.scriv/Faro.scrivx", enc.encode(scrivx)],
    ["Faro.scriv/Files/Data/PART1/content.rtf", enc.encode(rtf("Era il 1923 e la citt\\'e0 non dormiva.\\par"))],
    ["Faro.scriv/Files/Data/PART1/synopsis.txt", enc.encode("Tre giorni di bora.\n")],
    [
      "Faro.scriv/Files/Data/SC1/content.rtf",
      enc.encode(rtf('La {\\field{\\*\\fldinst{HYPERLINK "scrivcmt://C1"}}{\\fldrslt bora}} soffiava sul molo e il faro non si accese.\\par')),
    ],
    [
      "Faro.scriv/Files/Data/SC1/content.comments",
      enc.encode(`<?xml version="1.0" encoding="UTF-8"?>\n<Comments><Comment ID="C1" Color="1.0 1.0 0.0"><![CDATA[${rtf("Quale bora?")}]]></Comment></Comments>`),
    ],
    ["Faro.scriv/Files/Data/SC1/notes.rtf", enc.encode(rtf("Controllare il giornale.\\par"))],
    ["Faro.scriv/Files/Data/SC1/synopsis.txt", enc.encode("Caterina sul molo.")],
    ["Faro.scriv/Snapshots/SC1.snapshots/index.xml", enc.encode(`<Snapshots><Snapshot><Title>Seconda</Title><Date>2024-03-02 10:00:00 +0100</Date></Snapshot><Snapshot><Title>Prima</Title><Date>2024-03-01 09:30:00 +0100</Date></Snapshot></Snapshots>`)],
    ["Faro.scriv/Snapshots/SC1.snapshots/2024-03-02-10-00-00+0100.rtf", enc.encode(rtf("La bora soffiava.\\par"))],
    ["Faro.scriv/Snapshots/SC1.snapshots/2024-03-01-09-30-00+0100.rtf", enc.encode(rtf("La bora.\\par"))],
    ["Faro.scriv/Files/Data/SC2/content.rtf", enc.encode(rtf("Appunti per dopo.\\par"))],
    ["Faro.scriv/Files/Data/CAT/content.rtf", enc.encode(rtf("Caterina, la figlia del guardiano.\\par"))],
    ["Faro.scriv/Files/Data/IMG/content.png", png],
    ["Faro.scriv/Files/Data/NOTE/content.rtf", enc.encode(rtf("Raffiche fino a 150 km/h.\\par"))],
    ["Faro.scriv/Files/Data/MOLO/content.rtf", enc.encode(rtf("Il molo San Carlo.\\par"))],
    ["Faro.scriv/Settings/compile.xml", enc.encode("<Compile/>")],
  ]);

const find = (nodes: BinderNode[], title: string): BinderNode | undefined => {
  for (const n of nodes) {
    if (n.title === title) return n;
    const c = find(n.children ?? [], title);
    if (c) return c;
  }
};
const all = (nodes: BinderNode[]): BinderNode[] => nodes.flatMap((n) => [n, ...all(n.children ?? [])]);

describe("Scrivener import", () => {
  it("maps the binder, metadata and text of a project", async () => {
    const { project: p, report } = await importScrivener(scrivFilesFromMap(mini()));
    const section = (id: string) => p.sections.find((s) => s.id === id)!.nodes;
    expect(p.title).toBe("Faro");
    expect(p.kind).toBe("novel");
    expect(p.sections.map((s) => s.id)).toEqual(["manuscript", "research", "characters", "places", "maps", "drawings"]);
    expect(p.settings).toMatchObject({ dailyGoal: 750, manuscriptLanguage: "it", dictionary: "", storyYear: new Date().getFullYear() });
    expect(p.settings.labels).toEqual([{ id: "label-1", name: "Trama", color: "#ff0000" }]);
    expect(p.settings.keywords).toEqual([
      { id: "kw-10", name: "Mare", color: "#0000ff" },
      { id: "kw-11", name: "Bora", color: "#ffffff" },
    ]);

    // Manuscript: order and nesting; the folder keeps its own text.
    const ms = section("manuscript");
    expect(ms.map((n) => n.title)).toEqual(["Parte prima", "Il faro & la bora"]);
    const part = ms[0];
    expect(part).toMatchObject({ kind: "folder", label: "label-1", synopsis: "Tre giorni di bora." });
    expect(part.children!.map((n) => [n.kind, n.title])).toEqual([["scene", "Il molo"], ["scene", "Appunti"]]);
    expect(p.docs[part.id]).toBe("<p>Era il 1923 e la città non dormiva.</p>");

    const molo = find(ms, "Il molo")!;
    expect(molo).toMatchObject({ kind: "scene", status: "draft", label: "label-1", keywords: ["kw-10", "kw-11"], synopsis: "Caterina sul molo." });
    expect(molo.compile).toBeUndefined();
    expect(p.docs[molo.id]).toBe('<p>La <span data-comment="C1" data-comment-text="Quale bora?" data-color="#ffff00">bora</span> soffiava sul molo e il faro non si accese.</p>');
    expect(p.notes[molo.id]).toBe("Controllare il giornale.");
    expect(p.versions[molo.id].map((v) => [v.label, v.at, v.html])).toEqual([
      ["Prima", "2024-03-01T08:30:00.000Z", "<p>La bora.</p>"],
      ["Seconda", "2024-03-02T09:00:00.000Z", "<p>La bora soffiava.</p>"],
    ]);
    expect(find(ms, "Appunti")).toMatchObject({ compile: false });
    expect(find(ms, "Appunti")!.status).toBe("status-1");
    expect(find(ms, "Il faro & la bora")!.status).toBe("final");

    // Research, characters, places.
    const res = section("research");
    expect(res.map((n) => [n.kind, n.title])).toEqual([["media", "Trieste"], ["note", "La bora"]]);
    const img = res[0];
    expect(img.mime).toBe("image/png");
    expect(p.media[img.id]).toBeInstanceOf(Blob);
    expect(p.media[img.id].size).toBe(png.length);
    expect(p.docs[res[1].id]).toBe("<p>Raffiche fino a 150 km/h.</p>");
    expect(section("characters").map((n) => [n.kind, n.title])).toEqual([["character", "Caterina"]]);
    expect(section("places").map((n) => [n.kind, n.title])).toEqual([["place", "Molo Audace"]]);

    // Every text node has a document, and ids are unique.
    const nodes = p.sections.flatMap((s) => all(s.nodes));
    for (const n of nodes) if (["scene", "note", "character", "place"].includes(n.kind)) expect(typeof p.docs[n.id]).toBe("string");
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
    expect(nodes.some((n) => n.title === "Vecchia")).toBe(false);

    const r = Object.fromEntries(report.map((x) => [x.kind, x]));
    expect(r.trash.count).toBe(2);
    // A status of the project's own joins the list, after the four Nonpaper starts with.
    expect(p.settings.statuses?.at(-1)).toMatchObject({ id: "status-1", name: "Da buttare" });
    expect(r.unknownStatus).toBeUndefined();
    expect(r.collections).toEqual({ kind: "collections", count: 1, detail: "Da rivedere" });
    expect(p.settings.goals).toEqual({ words: 80000 });
    expect(r.projectTargets).toBeUndefined();
    expect(r.webArchives.detail).toBe("Una pagina");
    // A folder keeps its own text.
    expect(r.folderText).toBeUndefined();
    expect(p.docs[find(section("manuscript"), "Parte prima")!.id]).toContain("Era il 1923");
    expect(r.keywordHierarchy.count).toBe(1);
    expect(r.compileSettings.count).toBe(1);
  });

  it("refuses a folder without a .scrivx", async () => {
    await expect(importScrivener(scrivFilesFromMap(new Map([["a.txt", enc.encode("x")]])))).rejects.toBeInstanceOf(NotAScrivenerProjectError);
  });

  const TUTORIAL = "/Applications/Scrivener.app/Contents/Resources/Tutorial.scriv";
  it.skipIf(!existsSync(TUTORIAL))("imports Scrivener's own Tutorial project", async () => {
    const m = new Map<string, Uint8Array>();
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else m.set(p.slice(TUTORIAL.length + 1), new Uint8Array(readFileSync(p)));
      }
    };
    walk(TUTORIAL);
    const { project: p, report } = await importScrivener(scrivFilesFromMap(m));
    const section = (id: string) => p.sections.find((s) => s.id === id)!.nodes;
    expect(p.title).toBe("Tutorial");
    expect(p.settings.manuscriptLanguage).toBe("en");

    // The Draft: three parts, with their chapters in order.
    const ms = section("manuscript");
    expect(ms.map((n) => n.title)).toEqual(["The Basics", "Going Further", "Tips"]);
    expect(ms[0].children!.map((n) => n.title)).toEqual(["Get Oriented", "Get Organised", "Get It Out There", "Get Going"]);
    const scenes = all(ms).filter((n) => n.kind === "scene");
    expect(scenes.length).toBeGreaterThan(60);
    // "Main Interface" is a text with children: a folder with a text of its own.
    const main = find(ms, "Main Interface")!;
    expect(main.kind).toBe("folder");
    expect(p.docs[main.id].length).toBeGreaterThan(200);

    // Synopsis and notes.
    const sn = find(ms, "Synopsis & Notes")!;
    expect(sn.synopsis).toBe("This is the synopsis.");
    expect(p.notes[sn.id]).toBe("This is the notes area.");

    // Labels and status.
    expect(p.settings.labels!.map((l) => l.name)).toEqual(["Red", "Orange", "Yellow", "Green", "Blue", "Purple"]);
    expect(find(ms, "Label & Status")).toMatchObject({ label: "label-12", status: "todo" });
    expect(find(ms, "Styles")!.label).toBe("label-8");

    // Comments, footnotes, inline notes, pictures, headings and lists in the text.
    const cf = p.docs[find(ms, "Comments & Footnotes")!.id];
    expect(cf).toContain('<span data-comment="306420E0-2997-499B-AC4B-2C5E6355C0F2"');
    expect(cf).toContain('attached.</em><sup data-note="This is a footnote. For footnotes');
    expect(cf).toContain("<h2><strong>Adding Comments and Footnotes</strong></h2>");
    expect(cf).toMatch(/<ul><li><p>Click on the paperclip icon/);
    expect(cf).not.toMatch(/Scr_|scrivcmt/);
    const inline = p.docs[find(ms, "Inline Notes")!.id];
    expect(inline).toContain('This text has a footnote after it.<sup data-note="This is a footnote. When the text is compiled');
    expect(inline).toContain('<span data-annotation="" data-color="#9e0b03">And this is an annotation.');
    expect(p.docs[find(ms, "Composition Mode")!.id]).toMatch(/<img src="data:image\/png;base64,iVBORw0KGgo/);
    for (const html of Object.values(p.docs)) expect(html).not.toMatch(/\\Scrv_|<\$Scr_|<!\$Scr_/);

    // Snapshots.
    const snap = find(ms, "Snapshots")!;
    expect(p.versions[snap.id]).toHaveLength(1);
    expect(p.versions[snap.id][0]).toMatchObject({ label: "Sample Snapshot", at: "2006-08-23T18:33:44.000Z" });
    expect(p.versions[snap.id][0].html).toContain("Snapshots");

    // Research: the sheets as notes, the picture and the PDF as media; the sound is left out.
    const res = section("research");
    expect(res.map((n) => n.title)).toEqual(["START HERE", "Key Concepts", "Sheets", "Sunset", "spacewalk_info"]);
    expect(find(res, "Sunset")).toMatchObject({ kind: "media", mime: "image/jpeg" });
    expect(find(res, "spacewalk_info")).toMatchObject({ kind: "media", mime: "application/pdf", label: "label-8" });
    expect(p.media[find(res, "spacewalk_info")!.id].size).toBeGreaterThan(100_000);
    expect(find(res, "Character Sheet")!.kind).toBe("note");

    const kinds = report.map((r) => r.kind);
    expect(kinds).toEqual(expect.arrayContaining(["audioVideo", "collections", "internalLinks", "movedToResearch", "sectionTypes"]));
    expect(kinds).not.toContain("trash");
  });
});
