// @vitest-environment happy-dom
/** Section types, placeholders, the text of folders, and the formats made of items. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { BinderNode } from "../data/sample";
import { autoSection, sectionTypesOf, type SectionType } from "../project/sections";
import { itemRows, itemsZip, toCsv, toOpml } from "./items";
import { toLatex } from "./latex";
import { epubDefault, presetOf, presets, withPreset, type PrintLayout } from "./layout";
import { roman } from "./placeholders";
import { chaptersOf, type ExportSource } from "./source";
import { toMarkdown } from "./text";

const out = process.env.COMPILE_OUT;
if (out) mkdirSync(out, { recursive: true });
const keep = (name: string, data: Uint8Array | string) => out && writeFileSync(join(out, name), data);
const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const path = decodeURIComponent(new URL(String(url), "http://x").pathname).replace(/^\/@fs/, "");
    return new Response(readFileSync(path.startsWith(resolve("/")) && !path.startsWith("/node_modules") && !path.startsWith("/src") ? path : join(process.cwd(), path)));
  });
});
afterAll(() => void (globalThis.fetch = realFetch));

const scene = (id: string, title: string, more: Partial<BinderNode> = {}): BinderNode => ({ id, kind: "scene", title, ...more });
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const nodes: BinderNode[] = [
  scene("copy", "Diritti", { matter: "copyright" }),
  {
    id: "p1",
    kind: "folder",
    title: "Parte <$part:roman>",
    children: [
      { id: "c1", kind: "folder", title: "Capitolo <$chapter>", synopsis: 'Il "vento"; e\nil mare', children: [scene("s1", "Il molo", { status: "draft" }), scene("let", "Una lettera", { sectionType: "letter" }), scene("s2", "La bottega")] },
      { id: "c2", kind: "folder", title: "Il faro", children: [scene("s3", "=La notte", { compile: undefined, target: 500 })] },
    ],
  },
  scene("inter", "Intermezzo", { sectionType: "chapter" }),
  scene("s4", "Dopo"),
];
const docs: Record<string, string> = {
  copy: "<p>&lt;$title&gt;, &lt;$year&gt;, &lt;$wordcount&gt; parole</p>",
  p1: "<p>Testo della parte.</p>",
  s1: '<p>Capitolo n. &lt;$<strong>chapter&gt;</strong>: &lt;$nulla&gt; &amp; 100% vero_<sup data-note="Di &lt;$author&gt;."></sup></p><ol type="a" data-suffix=")"><li><p>uno</p></li></ol>',
  let: "<p>Cara Anna.</p>",
  s2: `<p>Bottega.</p><img src="${png}" alt="Molo">`,
  s3: "<p>Notte.</p>",
  inter: "<p>Pausa.</p>",
  s4: "<p>Fine.</p>",
};
const letter: SectionType = { id: "letter", name: "Lettera", like: "scene", title: true, page: true };
const source = (sections: SectionType[] = [letter], more: Partial<ExportSource> = {}): ExportSource => ({
  title: "Il guardiano",
  author: "Anna Rossi",
  language: "it",
  kind: "novel",
  chapters: chaptersOf(nodes, docs, sections),
  storyboards: {},
  words: 12345,
  sections,
  nodes,
  today: new Date(2026, 11, 15),
  names: { statuses: { draft: "Bozza" }, labels: {}, keywords: {} },
  ...more,
});
const labels = { by: "di", aboutWords: (n: number) => `${n}`, charsAndCartelle: () => "", contents: "Indice", picture: "Immagine" };
const order = (text: string, parts: string[]) =>
  parts.reduce((at, p) => {
    const i = text.indexOf(p, at + 1);
    expect(i, `${p} after ${at}`).toBeGreaterThan(at);
    return i;
  }, -1);

async function pages(src: ExportSource, l: PrintLayout, name: string) {
  const { manuscriptPdf } = await import("./manuscriptPdf");
  const bytes = await manuscriptPdf(src, l, labels);
  keep(`${name}.pdf`, bytes);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), useWorkerFetch: false }).promise;
  const texts: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) texts.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ").replace(/\s+/g, " "));
  return texts;
}

describe("section types", () => {
  it("are guessed from the binder, and the writer's choice wins", () => {
    expect(autoSection(nodes[1])).toBe("part");
    expect(autoSection(nodes[1].children![0])).toBe("chapter");
    const ch = chaptersOf(nodes, docs, [letter]);
    expect(ch.map((c) => [c.title, c.level, c.scenes.map((s) => s.id)])).toEqual([
      ["", undefined, ["copy"]],
      ["Parte <$part:roman>", "part", ["p1"]],
      ["Capitolo <$chapter>", "chapter", ["s1", "let", "s2"]],
      ["Il faro", "chapter", ["s3"]],
      ["Intermezzo", "chapter", ["inter", "s4"]],
    ]);
    // A type taken off the list: the item goes back to what it would be.
    expect(chaptersOf(nodes, docs)[2].scenes[1].section).toBe("scene");
    expect(sectionTypesOf([{ ...letter, id: "scene", like: "chapter" }])[2].like).toBe("scene");
  });

  it("sets a folder as a scene inside its chapter", () => {
    const list: BinderNode[] = [{ id: "a", kind: "folder", title: "Uno", children: [scene("x", "X"), { id: "b", kind: "folder", title: "Dentro", sectionType: "scene", children: [scene("y", "Y")] }, scene("z", "Z")] }];
    const ch = chaptersOf(list, { x: "<p>x</p>", y: "<p>y</p>", z: "<p>z</p>" });
    expect(ch.map((c) => c.scenes.map((s) => s.id))).toEqual([["x", "b", "y", "z"]]);
    // Neither a title to show nor a text: no stray mark.
    expect(toMarkdown({ ...source([]), chapters: ch }, { x: "<p>x</p>", y: "<p>y</p>", z: "<p>z</p>" }).match(/\* \* \*/g)).toHaveLength(2);
  });

  it("PDF: own page, title and mark, as the type says", async () => {
    const run: PrintLayout = { ...presets.reading, chapter: { ...presets.reading.chapter, start: "page" } };
    const t = await pages(source([letter, { id: "chapter", like: "chapter", page: false, separator: "~" }]), run, "sections");
    const at = (s: string) => t.findIndex((x) => x.includes(s));
    expect(at("Una lettera")).toBeGreaterThan(at("Capitolo n."));
    expect(at("Cara Anna")).toBe(at("Una lettera"));
    expect(t[at("Il faro")]).toMatch(/~ Il faro/);
    expect(at("Il faro")).toBe(at("Bottega"));
    expect(t.join(" ")).not.toContain("Il molo");
    const hidden = await pages(source([letter, { id: "chapter", like: "chapter", title: false }]), run, "hidden");
    expect(hidden.join(" ")).not.toContain("Il faro");
    expect(hidden.findIndex((x) => x.includes("Notte."))).toBeGreaterThan(hidden.findIndex((x) => x.includes("Bottega")));
  });

  it("every other format follows them, and the folder's text comes after its title", async () => {
    const src = source();
    const l = { ...presets.reading, titlePage: false };
    const { manuscriptDocx } = await import("./docx");
    const docx = new Uint8Array(await (await manuscriptDocx(src, l, labels)).arrayBuffer());
    keep("sections.docx", docx);
    const word = strFromU8(unzipSync(docx)["word/document.xml"]);
    order(word, ["Parte I", "Testo della parte", "Capitolo 1", "<w:pageBreakBefore/>", "Una lettera", "Cara Anna", "Il faro", "Intermezzo"]);
    const { toOdt } = await import("./odt");
    const odt = await toOdt(src, l, labels);
    keep("sections.odt", odt);
    order(strFromU8(unzipSync(odt)["content.xml"]).split("<office:body>")[1], ["Parte I", "Testo della parte", "Capitolo 1", "Una lettera", "Cara Anna", "Il faro"]);
    const { toEpub } = await import("./epub");
    const epub = await toEpub(src, epubDefault, { contents: "Indice", start: "Inizio", landmarks: "Punti", titlePage: "Frontespizio", summary: "" });
    keep("sections.epub", epub);
    const f = unzipSync(epub);
    const text = Object.keys(f).filter((k) => /ch-\d+/.test(k)).sort().map((k) => strFromU8(f[k])).join("\n");
    order(text, ["doc-part", "Parte I", "Testo della parte", "doc-chapter", '<hr class="newpage"/>', "Una lettera", "Cara Anna"]);
    const { toHtml } = await import("./html");
    order(toHtml(src, epubDefault, { contents: "Indice", start: "Inizio" }).split("<main>")[1], ["Parte I", "Testo della parte", '<hr class="newpage"/>', "Una lettera"]);
    const { toPlainText } = await import("./plainText");
    order(toPlainText(src, labels), ["PARTE I", "Testo della parte", "CAPITOLO 1", "Una lettera", "Cara Anna"]);
  });

  it("stay with the book when the model changes", () => {
    const l = withPreset({ ...presets.a5, sections: [letter] }, "pocket");
    expect(l.sections).toEqual([letter]);
    expect(presetOf(l)).toBe("pocket");
  });
});

describe("placeholders", () => {
  it("take their value on export, also across bold and in titles; unknown ones stay", () => {
    const md = toMarkdown(source(), docs);
    expect(md).toContain("Il guardiano, 2026, 12.345 parole");
    expect(md).toContain("## Parte I\n");
    expect(md).toContain("### Capitolo 1\n");
    expect(md).toMatch(/Capitolo n\\?\. 1/);
    expect(md).toContain("$nulla");
    expect(md).toContain("Di Anna Rossi.");
    expect([4, 9, 14, 1990].map(roman)).toEqual(["IV", "IX", "XIV", "MCMXC"]);
  });
  it("count chapters whose title is hidden", () => {
    const md = toMarkdown(source([{ id: "chapter", like: "chapter", title: false }]), { ...docs, s3: "<p>Cap &lt;$chapter&gt;</p>" });
    expect(md).toContain("Cap 2");
    expect(md).not.toContain("Il faro");
  });
});

describe("MultiMarkdown and LaTeX", () => {
  it("MultiMarkdown: metadata, numbered notes", () => {
    const md = toMarkdown(source(), docs, "multimarkdown");
    expect(md.startsWith("Title: Il guardiano\nAuthor: Anna Rossi\nLanguage: it\n\n")).toBe(true);
    expect(md).toContain("[^1]: Di Anna Rossi.");
    expect(md).toMatch(/vero\\?_\[\^1\]/);
    expect(md).toContain("\n# Parte I\n");
  });
  it("LaTeX: every special character escaped, headings, notes, lists and pictures", () => {
    const { tex, files } = toLatex(source(), presets["book-14x21"], labels);
    keep("book.tex", tex);
    order(tex, ["\\begin{document}", "\\frontmatter", "Il guardiano, 2026", "\\mainmatter", "\\part{Parte I}", "Testo della parte.", "\\chapter{Capitolo 1}", "\\& 100\\% vero\\_\\footnote{Di Anna Rossi.}", "[label=\\alph*)]", "\\section*{Una lettera}", "\\chapter{Il faro}", "\\end{document}"]);
    expect(tex).toContain("\\includegraphics");
    expect(Object.keys(files)).toEqual(["images/picture-1.png"]);
    const count = (s: string) => tex.split(s).length - 1;
    expect(count("\\begin{")).toBe(count("\\end{"));
    const bare = tex.replace(/\\[{}]/g, "").replace(/%[^\n]*/g, "");
    expect(bare.split("{").length).toBe(bare.split("}").length);
  });
});

describe("the manuscript item by item", () => {
  const table = { columns: { position: "N", title: "Titolo", type: "Tipo", status: "Stato", label: "Et", keywords: "P", synopsis: "Sinossi", words: "Parole", characters: "B", target: "O", when: "Q", book: "Libro" }, yes: "Sì", no: "No", type: (id: string) => id };
  it("OPML nests titles with their synopses", () => {
    const x = toOpml(source());
    const doc = new DOMParser().parseFromString(x, "text/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(x).toContain('<outline text="Capitolo &lt;$chapter&gt;" _note="Il &quot;vento&quot;; e&#10;il mare">');
    expect(x.match(/<outline /g)).toHaveLength(10);
  });
  it("CSV: one row an item, folders count what they hold, no text becomes a formula", () => {
    const rows = itemRows(source(), docs, table);
    expect(rows.map((r) => r[0])).toEqual(["N", "1", "2", "2.1", "2.1.1", "2.1.2", "2.1.3", "2.2", "2.2.1", "3", "4"]);
    const by = (t: string) => rows.find((r) => r[1] === t)!;
    expect(by("Una lettera")[2]).toBe("Lettera");
    expect(by("Il molo")[3]).toBe("Bozza");
    expect(Number(by("Parte <$part:roman>")[7])).toBe(3 + Number(by("Capitolo <$chapter>")[7]) + Number(by("Il faro")[7]));
    const csv = toCsv(rows, "it");
    expect(csv.startsWith("﻿N;Titolo;")).toBe(true);
    expect(csv).toContain('"Il ""vento""; e\nil mare"');
    expect(csv).toContain("'=La notte");
    expect(toCsv([["a", "b"]], "en")).toContain("a,b");
  });
  it("a file for each text, in the order of the binder", async () => {
    for (const format of ["md", "txt", "docx"] as const) {
      const f = unzipSync(await itemsZip(source(), docs, { format, layout: presets.cartella, labels }));
      const names = Object.keys(f).filter((n) => !n.endsWith("/"));
      expect(names).toHaveLength(8);
      expect(names).toContain(`Il guardiano/02 Parte $part roman/00 Parte $part roman.${format}`);
      expect(names).toContain(`Il guardiano/02 Parte $part roman/01 Capitolo $chapter/01 Il molo.${format}`);
      const molo = f[`Il guardiano/02 Parte $part roman/01 Capitolo $chapter/01 Il molo.${format}`];
      if (format === "docx") expect(strFromU8(unzipSync(molo)["word/document.xml"])).toContain("100% vero_");
      // An item is the writer's text: its placeholders stay as typed.
      else expect(strFromU8(molo)).toContain("$nulla");
    }
  });
});

describe("the board on paper", () => {
  it("cards eight a page, the outline with its head on every page", async () => {
    const { cardsPdf, outlinePdf } = await import("./boardPdf");
    const { PDFDocument } = await import("pdf-lib");
    const long = "Caterina riapre il negozio e arriva un cliente che non fuma. ".repeat(14);
    const cards = await cardsPdf("Il guardiano", "it", Array.from({ length: 9 }, (_, i) => ({ number: String(i + 1), title: i ? "La tabaccheria" : "Un titolo molto lungo che non sta su una riga sola e nemmeno su due righe della scheda", synopsis: i % 2 ? long : "Breve.", foot: "Bozza, 46 parole", color: "#d9534f" })), "a4");
    keep("cards.pdf", cards);
    expect((await PDFDocument.load(cards)).getPageCount()).toBe(2);
    const outline = await outlinePdf(
      "Il guardiano",
      "it",
      [{ name: "Titolo", share: 2 }, { name: "Sinossi", share: 4 }, { name: "Parole", share: 1, right: true }],
      Array.from({ length: 40 }, (_, i) => ({ depth: i % 3, folder: i % 3 < 2, cells: [`Voce ${i + 1}`, i % 4 ? "Breve." : long, "1.234"] })),
      "a4",
    );
    keep("outline.pdf", outline);
    expect((await PDFDocument.load(outline)).getPageCount()).toBeGreaterThan(1);
  });
});
