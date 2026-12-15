// @vitest-environment happy-dom
/** Pages around the book, layout options, replacements and the writer's styles, in every prose format. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { BinderNode, Matter } from "../data/sample";
import { defaultStyles } from "../editor/styles";
import { activeStyles, foreignFonts, openings, replaceAcross } from "./compile";
import { epubDefault, presetOf, presets, type PrintLayout } from "./layout";
import { chaptersOf, withEndnotes, type ExportSource } from "./source";

const out = process.env.COMPILE_OUT;
if (out) mkdirSync(out, { recursive: true });
const keep = (name: string, data: Uint8Array | string) => out && writeFileSync(join(out, name), data);

const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const path = decodeURIComponent(new URL(String(url), "http://x").pathname).replace(/^\/@fs/, "");
    const file = path.startsWith(resolve("/")) && !path.startsWith("/node_modules") && !path.startsWith("/src") ? path : join(process.cwd(), path);
    return new Response(readFileSync(file));
  });
});
afterAll(() => void (globalThis.fetch = realFetch));

const scene = (id: string, title: string, matter?: Matter): BinderNode => ({ id, kind: "scene", title, ...(matter && { matter }) });
const nodes: BinderNode[] = [
  { id: "drawer", kind: "folder", title: "Pagine", children: [scene("ack", "Ringraziamenti", "acknowledgements"), scene("ded", "Dedica", "dedication")] },
  {
    id: "p1",
    kind: "folder",
    title: "Parte prima",
    children: [
      { id: "c1", kind: "folder", title: "Il vento", children: [scene("s1", "Il molo"), scene("copy", "Diritti", "copyright"), scene("s2", "La tabaccheria")] },
      { id: "c2", kind: "folder", title: "La Lanterna", children: [scene("s3", "La notte")] },
    ],
  },
  scene("about", "L'autrice", "about"),
  scene("pre", "Prefazione", "preface"),
  scene("epi", "Epigrafe", "epigraph"),
  { ...scene("no", "Mai", "preface"), compile: false },
];
const filler = "La bora arrivò prima dell'alba e Caterina la sentì battere contro le persiane della stanza sopra la tabaccheria. ".repeat(6);
const docs: Record<string, string> = {
  ack: "<p>Grazie a Trieste.</p>",
  ded: "<p><em>A mia madre</em></p>",
  copy: "<p>© 2026 Anna Rossi</p><p>Tutti i diritti riservati.</p>",
  about: "<p>Anna Rossi vive a Muggia.</p>",
  pre: `<p>Questa storia è vera.<sup data-note="Quasi."></sup></p>`,
  epi: "<p>Chi va per mare naviga.</p>",
  no: "<p>FUORI</p>",
  s1:
    `<p>Caterina <strong>Vi</strong>dali guardò il mare -- e tacque.</p>${`<p>${filler}</p>`.repeat(6)}` +
    '<h2>Al porto</h2><p data-style="letter">Cara Anna, torno presto.</p>' +
    '<p>Un <span style="color: rgb(180, 30, 30)">segno rosso</span>, un <span style="font-size: 20pt">grido</span>, un <span style="font-family: &quot;Courier Prime&quot;">telegramma</span>, una <span style="font-family: Papyrus">scritta</span>, <span data-cstyle="smallcaps">maiuscoletto</span>, H<sub>2</sub>O.</p>',
  s2: `<p>Aprì la bottega.</p>`,
  s3: `${`<p>${filler}</p>`.repeat(4)}`,
};
const labels = { by: "di", aboutWords: (n: number) => `${n} parole`, charsAndCartelle: () => "", contents: "Indice" };
const epubLabels = { contents: "Indice", start: "Inizio", landmarks: "Punti", titlePage: "Frontespizio", summary: "Testo" };
const source = (more: Partial<ExportSource> = {}): ExportSource => ({
  title: "Il guardiano",
  author: "Anna Rossi",
  language: "it",
  kind: "novel",
  chapters: chaptersOf(nodes, docs),
  storyboards: {},
  words: 900,
  noteLabels: { notes: "Note", bibliography: "Bibliografia" },
  ...more,
});
const book: PrintLayout = { ...presets["book-14x21"], toc: true };

/** The text of every page of a PDF. */
async function pagesOf(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice(), useWorkerFetch: false }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++)
    pages.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ").replace(/\s+/g, " ").replace(/Vi dali/g, "Vidali").replace(/- (?=\p{L})/gu, ""));
  return pages;
}
async function pdf(src: ExportSource, l: PrintLayout, name: string) {
  const { manuscriptPdf } = await import("./manuscriptPdf");
  const bytes = await manuscriptPdf(src, l, labels);
  keep(`${name}.pdf`, bytes);
  return pagesOf(bytes);
}
async function docx(src: ExportSource, l: PrintLayout, name: string) {
  const { manuscriptDocx } = await import("./docx");
  const bytes = new Uint8Array(await (await manuscriptDocx(src, l, labels)).arrayBuffer());
  keep(`${name}.docx`, bytes);
  const f = unzipSync(bytes);
  return { doc: strFromU8(f["word/document.xml"]), styles: strFromU8(f["word/styles.xml"]), settings: strFromU8(f["word/settings.xml"]) };
}
async function odt(src: ExportSource, l: PrintLayout, name: string) {
  const { toOdt } = await import("./odt");
  const bytes = await toOdt(src, l, labels);
  keep(`${name}.odt`, bytes);
  const f = unzipSync(bytes);
  return { doc: strFromU8(f["content.xml"]), styles: strFromU8(f["styles.xml"]) };
}
/** Each piece after the one before it. */
const inOrder = (text: string, parts: string[]) => {
  let at = -1;
  for (const p of parts) {
    const i = text.indexOf(p, at + 1);
    expect(i, `${p} after position ${at}`).toBeGreaterThan(at);
    at = i;
  }
};
const order = ["© 2026 Anna Rossi", "A mia madre", "Chi va per mare", "Questa storia", "guardò il mare", "Grazie a Trieste", "vive a Muggia"];

describe("pages before and after the text", () => {
  it("are lifted out of the manuscript in the order of a book", () => {
    const chapters = chaptersOf(nodes, docs);
    expect(chapters.map((c) => c.matter ?? c.title)).toEqual(["copyright", "dedication", "epigraph", "preface", "Parte prima", "Il vento", "La Lanterna", "acknowledgements", "about"]);
    expect(chapters.filter((c) => c.matter).map((c) => c.title)).toEqual(["", "", "", "Prefazione", "Ringraziamenti", "L'autrice"]);
    expect(chapters[5].scenes.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(JSON.stringify(chapters)).not.toContain("FUORI");
  });

  it("leaves the bibliography between the last chapter and the acknowledgements", () => {
    const src = withEndnotes(source({ references: { k: { title: "Carso", citation: "S", bib: "Slataper, Il mio Carso" } }, cited: ["k"] }));
    expect(src.chapters.slice(-3).map((c) => c.title)).toEqual(["Bibliografia", "Ringraziamenti", "L'autrice"]);
  });

  it("PDF: each on its own page, copyright on the back of the title page, text on a right-hand page", async () => {
    const pages = await pdf(source(), book, "book");
    const at = (s: string) => pages.findIndex((p) => p.includes(s)) + 1;
    expect(at("© 2026")).toBe(2);
    expect(at("A mia madre")).toBe(3);
    expect(at("Chi va per mare")).toBe(5);
    expect(at("Indice")).toBe(7);
    expect(pages[2].trim()).toBe("A mia madre");
    expect(at("guardò il mare") % 2).toBe(1);
    expect(at("vive a Muggia")).toBe(pages.length);
  });

  it("PDF: a manuscript numbers from the preface, not from the dedication", async () => {
    const pages = await pdf(source(), { ...presets.cartella, toc: true }, "cartella");
    expect(pages.find((p) => p.includes("A mia madre"))!.trim()).toBe("A mia madre");
    expect(pages.find((p) => p.includes("Questa storia"))).toMatch(/^1 |\b1\b/);
  });

  it("DOCX, ODT, EPUB, HTML, text and Markdown keep the order and the untitled pages untitled", async () => {
    const { toEpub } = await import("./epub");
    const { toHtml } = await import("./html");
    const { toPlainText } = await import("./plainText");
    const { toMarkdown } = await import("./text");
    const w = await docx(source(), book, "book");
    inOrder(w.doc, order);
    expect(w.doc).toContain('<w:vAlign w:val="bottom"/>');
    const o = await odt(source(), book, "book");
    inOrder(o.doc, order);
    const epub = await toEpub(source(), epubDefault, epubLabels);
    keep("book.epub", epub);
    const f = unzipSync(epub);
    const texts = Object.keys(f).filter((k) => k.startsWith("OEBPS/text/ch-")).sort().map((k) => strFromU8(f[k]));
    inOrder(texts.join(""), order);
    expect(texts[1]).toContain('epub:type="dedication" role="doc-dedication" aria-label="Dedica"');
    expect(texts[1]).toContain('<body epub:type="frontmatter">');
    expect(texts.at(-2)).toContain('epub:type="acknowledgments" role="doc-acknowledgments"');
    const nav = strFromU8(f["OEBPS/nav.xhtml"]);
    expect(nav).not.toContain("Dedica");
    expect(nav).toContain("Prefazione");
    expect(nav).toContain('epub:type="bodymatter" href="text/ch-005.xhtml"');
    const html = toHtml(source(), epubDefault, epubLabels);
    keep("book.html", html);
    inOrder(html, order);
    const txt = toPlainText(source(), { picture: "Immagine" });
    inOrder(txt, order);
    expect(txt).toContain("A mia madre\n\n\nChi va");
    const md = toMarkdown(source(), docs);
    inOrder(md, order);
    for (const s of [w.doc, o.doc, texts.join(""), html, txt, md]) {
      expect(s).not.toContain("FUORI");
      expect(s).not.toContain("Pagine");
    }
    for (const s of [txt, md]) expect(s).not.toContain("Epigrafe");
  });
});

describe("layout options", () => {
  it("prints contents with the real page numbers", async () => {
    const pages = await pdf(source(), book, "contents");
    const contents = pages.find((p) => p.includes("Indice"))!;
    for (const [title, words] of [["Il vento", "Vidali"], ["La Lanterna", ""], ["Prefazione", "Questa storia"], ["Ringraziamenti", "Grazie a Trieste"]]) {
      const page = pages.findIndex((p) => !p.includes("Indice") && p.includes(title) && p.includes(words)) + 1;
      const printed = new RegExp(`${title}\\s*(\\d+)`).exec(contents)?.[1];
      expect(Number(printed), title).toBe(page);
    }
  });

  it("gives Word and OpenDocument contents that hold only chapters", async () => {
    const w = await docx(source(), book, "contents");
    expect(w.doc).toContain("TOC");
    expect(w.doc).toContain('\\o &quot;1-2&quot;');
    expect(w.doc).toContain('w:pStyle w:val="Heading3"'); // "Al porto", below part and chapter
    const o = await odt(source(), book, "contents");
    const toc = /<text:index-body>.*?<\/text:index-body>/s.exec(o.doc)![0];
    expect([...toc.matchAll(/">([^<]+)<text:tab\/>(\d*)/g)].map((m) => [m[1], !!m[2]])).toEqual([["Prefazione", true], ["Parte prima", true], ["Il vento", true], ["La Lanterna", true], ["Ringraziamenti", true], ["L'autrice", true]]);
  });

  it("puts parts on their own page or on their first chapter's", async () => {
    const chapters = chaptersOf(nodes, docs);
    const starts = (l: PrintLayout) => openings(chapters, l).filter((o) => !o.chapter.matter).map((o) => o.page);
    expect(starts(book)).toEqual([true, true, true]);
    expect(starts({ ...book, partPage: false })).toEqual([true, false, true]);
    const runOn: PrintLayout = { ...book, chapter: { ...book.chapter, start: "continue" } };
    expect(starts(runOn)).toEqual([true, false, false]);
    expect(starts({ ...runOn, partPage: true })).toEqual([true, true, false]);
    const pages = await pdf(source(), { ...book, partPage: false }, "parts");
    expect(pages.some((p) => p.includes("Parte prima") && p.includes("Il vento") && p.includes("Vidali"))).toBe(true);
  });

  it("prints scene titles when asked, in every laid-out format", async () => {
    const { toEpub } = await import("./epub");
    const l = { ...book, sceneTitles: true };
    expect((await pdf(source(), l, "scenes")).join(" ")).toContain("La tabaccheria");
    expect((await pdf(source(), book, "book")).join(" ")).not.toContain("La tabaccheria");
    expect((await docx(source(), l, "scenes")).doc).toContain("La tabaccheria");
    expect((await odt(source(), l, "scenes")).doc).toContain("La tabaccheria");
    const f = unzipSync(await toEpub(source(), { ...epubDefault, sceneTitles: true }, epubLabels));
    expect(strFromU8(f["OEBPS/text/ch-006.xhtml"])).toContain('class="scenetitle">La tabaccheria<');
  });

  it("opens layouts saved before these options, and presets survive replacements", () => {
    for (const p of Object.values(presets)) expect(p.toc).toBeUndefined();
    expect(presetOf({ ...structuredClone(presets.a5), replacements: [{ find: "a", replace: "b" }] })).toBe("a5");
    expect(presetOf({ ...presets.a5, toc: true })).toBeNull();
  });
});

describe("replacements", () => {
  it("work across pieces, in order, and never loop on their own result", () => {
    expect(replaceAcross(["Caterina ", "Vi", "dali", "!"], [{ find: "Vidali", replace: "Sain" }])).toEqual(["Caterina ", "Sain", "", "!"]);
    expect(replaceAcross(["aa"], [{ find: "a", replace: "aa" }])).toEqual(["aaaa"]);
    expect(replaceAcross(["", "x"], [{ find: "", replace: "y" }, { find: "x", replace: "$&" }])).toEqual(["", "$&"]);
  });

  it("reach every format and leave the source alone", async () => {
    const { toEpub } = await import("./epub");
    const { toHtml } = await import("./html");
    const { toPlainText } = await import("./plainText");
    const { toMarkdown } = await import("./text");
    const src = source({ replacements: [{ find: "Vidali", replace: "Sain" }, { find: " -- ", replace: " – " }, { find: "Quasi", replace: "Del tutto" }] });
    const before = JSON.stringify(src.chapters);
    const f = unzipSync(await toEpub(src, epubDefault, epubLabels));
    const plain = (xml: string) => xml.replace(/<[^>]+>/g, "").replace(/\*\*/g, "");
    const all = {
      pdf: (await pdf(src, book, "replaced")).join(" "),
      docx: plain((await docx(src, book, "replaced")).doc),
      odt: plain((await odt(src, book, "replaced")).doc),
      epub: plain(strFromU8(f["OEBPS/text/ch-006.xhtml"])),
      html: plain(toHtml(src, epubDefault, epubLabels)),
      txt: toPlainText(src, { picture: "" }),
      md: plain(toMarkdown(src, docs)),
    };
    for (const [name, s] of Object.entries(all)) {
      expect(s.replace(/\s+/g, " "), name).toContain("Sain guardò il mare – e tacque");
      expect(s, name).not.toContain("Vidali");
    }
    expect(all.txt).toContain("Del tutto.");
    expect(all.md).toContain("Del tutto.");
    expect(JSON.stringify(src.chapters)).toBe(before);
  });
});

describe("the writer's styles", () => {
  const styles = defaultStyles((k) => ({ letter: "Lettera", smallcaps: "Maiuscoletto" })[k] ?? k).map((s) =>
    s.id === "letter" ? { ...s, color: "#224488", font: "Literata", size: 13 } : s.id === "h1" ? { ...s, color: "#aa0000" } : s,
  );

  it("leaves built-in styles nobody changed to the layout", () => {
    expect(activeStyles(undefined, true).map((s) => s.id)).not.toContain("h1");
    expect(activeStyles(styles, true).map((s) => s.id)).toContain("h1");
    // With the layout in charge a style keeps what it means, not its type.
    expect(activeStyles(styles, false).find((s) => s.id === "letter")).toEqual({ id: "letter", name: "Lettera", kind: "paragraph", italic: true, inset: 1.6, indent: 0 });
  });

  it("names the fonts a PDF cannot hold", () => {
    expect(foreignFonts(source({ styles }))).toEqual(["Papyrus"]);
  });

  it("DOCX: real named styles, and type set by hand", async () => {
    const w = await docx(source({ styles }), book, "styled");
    expect(w.styles).toMatch(/w:styleId="np-letter"[^>]*>.*?w:val="Lettera"/s);
    expect(w.styles).toMatch(/w:type="character" w:styleId="nc-smallcaps"/);
    expect(w.doc).toContain('w:pStyle w:val="np-letter"');
    expect(w.doc).toContain('w:rStyle w:val="nc-smallcaps"');
    expect(w.doc).toContain('w:color w:val="b41e1e"');
    expect(w.doc).toContain('w:ascii="Papyrus"');
    expect(w.doc).toContain('w:val="subscript"');
    const plainOne = await docx(source({ styles }), { ...book, textStyles: false }, "unstyled");
    expect(plainOne.doc).not.toContain("b41e1e");
    expect(plainOne.doc).not.toContain("Papyrus");
    expect(plainOne.styles).not.toContain("224488");
    expect(plainOne.doc).toContain('w:pStyle w:val="np-letter"');
  });

  it("ODT: named styles and fonts declared", async () => {
    const o = await odt(source({ styles }), book, "styled");
    expect(o.styles).toContain('style:display-name="Lettera"');
    expect(o.styles).toContain('fo:color="#224488"');
    expect(o.doc).toContain('fo:color="#b41e1e"');
    expect(o.doc).toContain('style:font-face style:name="Papyrus"');
    expect(o.doc).toContain('style:text-position="sub 58%"');
  });

  it("EPUB and HTML: classes, relative sizes, the app's fonts inside the book", async () => {
    const { toEpub } = await import("./epub");
    const { toHtml } = await import("./html");
    const bytes = await toEpub(source({ styles }), epubDefault, epubLabels);
    keep("styled.epub", bytes);
    const f = unzipSync(bytes);
    const text = strFromU8(f["OEBPS/text/ch-006.xhtml"]);
    const css = strFromU8(f["OEBPS/css/book.css"]);
    expect(text).toContain('<p class="ps-letter">');
    expect(text).toContain('<span class="cs-smallcaps">');
    expect(text).toContain('<span style="font-size: 1.538em">grido</span>');
    expect(css).toContain("section p.ps-letter { font-family: \"Literata\", serif;");
    expect(css).toContain("section .inner.ps-h1 {");
    expect(Object.keys(f).filter((k) => /fonts\/(courier|literata)-/.test(k))).toHaveLength(8);
    const html = toHtml(source({ styles }), epubDefault, epubLabels);
    keep("styled.html", html);
    expect(html).toContain('class="inner ps-h1"');
    const bare = toHtml(source({ styles }), { ...epubDefault, textStyles: false }, epubLabels);
    expect(bare).not.toContain("#b41e1e");
    expect(bare).toContain("cs-smallcaps");
  });

  it("PDF: builds with the app's fonts and falls back for the computer's", async () => {
    const pages = await pdf(source({ styles }), book, "styled");
    expect(pages.join(" ")).toContain("MAIUSCOLETTO");
    expect(pages.join(" ")).toContain("scritta");
    await pdf(source({ styles }), { ...presets.cartella, sceneTitles: true }, "styled-cartella");
  });
});
