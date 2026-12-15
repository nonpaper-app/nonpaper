// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { parseHtml } from "./source";

describe("export paragraphs from the editor's HTML", () => {
  it("keeps marks, links, styles, lists, breaks, pictures and tables in reading order", () => {
    const png = "data:image/png;base64,AAAA";
    const ps = parseHtml(
      [
        "<h2>Uno</h2>",
        '<p style="text-align: center"><u>sotto</u> <s>via</s> <mark>giallo</mark> <a href="https://x.org">link</a></p>',
        "<blockquote><p>Citata.</p></blockquote>",
        "<ol><li><p>primo</p><ul><li><p>dentro</p></li></ul></li><li><p>secondo</p></li></ol>",
        "<hr>",
        `<img src="${png}" alt="Molo">`,
        "<table><tbody><tr><th><p>A</p></th><th><p>B</p></th></tr><tr><td><p>1</p><p>2</p></td><td><p><em>x</em></p></td></tr></tbody></table>",
      ].join(""),
    );
    expect(ps.map((p) => p.style ?? (p.picture ? "picture" : p.table ? "table" : "p"))).toEqual(["h2", "p", "quote", "ordered", "bullet", "ordered", "break", "picture", "table"]);
    expect(ps[1].align).toBe("center");
    expect(ps[1].runs.filter((r) => r.text.trim()).map((r) => Object.keys(r).filter((k) => k !== "text"))).toEqual([["underline"], ["strike"], ["highlight"], ["href"]]);
    expect(ps[3]).toMatchObject({ num: 1, depth: 0 });
    expect(ps[4]).toMatchObject({ depth: 1 });
    expect(ps[5]).toMatchObject({ num: 2, depth: 0 });
    expect(ps[7].picture).toEqual({ src: png, alt: "Molo" });
    expect(ps[8].table?.header).toBe(true);
    expect(ps[8].table?.rows[1][0].map((r) => r.text).join("")).toBe("1 / 2");
    expect(ps[8].table?.rows[1][1][0]).toMatchObject({ text: "x", italic: true });
  });
});

describe("what stays out of the book", () => {
  it("leaves out annotations, keeps commented words, skips items left out of the export", async () => {
    const ps = parseHtml('<p><span data-comment="c" data-comment-text="x">La bora</span> arrivò<span data-annotation=""> controllare</span>.</p>');
    expect(ps[0].runs.map((r) => r.text).join("")).toBe("La bora arrivò.");
    const { chaptersOf } = await import("./source");
    const chapters = chaptersOf(
      [
        { id: "f", kind: "folder", title: "Uno", children: [{ id: "a", kind: "scene", title: "A" }, { id: "b", kind: "scene", title: "B", compile: false }] },
        { id: "g", kind: "folder", title: "Appunti", compile: false, children: [{ id: "c", kind: "scene", title: "C" }] },
      ],
      { a: "<p>a</p>", b: "<p>b</p>", c: "<p>c</p>" },
    );
    expect(chapters.map((c) => [c.title, c.scenes.map((s) => s.id)])).toEqual([["Uno", ["a"]]]);
  });
});

describe("list markers", () => {
  it("carry the marker the writer chose into every format", async () => {
    const ps = parseHtml('<ol type="a" data-suffix=")"><li><p>uno</p></li><li><p>due</p></li></ol><ul data-marker="check"><li><p>ok</p></li></ul><ul><li><p>plain</p></li></ul>');
    expect(ps.map((p) => p.marker)).toEqual(["a)", "a)", "check", undefined]);
    const { toEpub } = await import("./epub");
    const { epubDefault } = await import("./layout");
    const { strFromU8, unzipSync } = await import("fflate");
    const book = { title: "T", author: "", language: "it", kind: "novel" as const, chapters: [{ title: "Uno", depth: 0, scenes: [{ id: "s", title: "s", paragraphs: ps }] }], storyboards: {}, words: 4 };
    const ch = strFromU8(unzipSync(await toEpub(book, epubDefault, { contents: "Indice", start: "Inizio", landmarks: "Punti", titlePage: "Frontespizio", summary: "" }))["OEBPS/text/ch-001.xhtml"]);
    expect(ch).toContain('<ol type="a" class="np-lower-alpha-paren">');
    expect(ch).toContain("<ul style=\"list-style-type: '✓  '\">");
    expect(ch).toContain("<ul><li><p>plain</p></li></ul>");
    const { manuscriptDocx } = await import("./docx");
    const { presets } = await import("./layout");
    const blob = await manuscriptDocx(book, Object.values(presets)[0], { by: "di", aboutWords: (n) => `${n}`, charsAndCartelle: () => "" });
    const numbering = strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))["word/numbering.xml"]);
    expect(numbering).toContain('w:lvlText w:val="%1)"');
    expect(numbering).toContain('w:numFmt w:val="upperRoman"');
  });
});

describe("lists in the EPUB", () => {
  it("keeps a numbered list after a bulleted one apart, and second paragraphs inside their item", async () => {
    const { toEpub } = await import("./epub");
    const { epubDefault } = await import("./layout");
    const { strFromU8, unzipSync } = await import("fflate");
    const paragraphs = parseHtml("<ul><li><p>a</p><p>a2</p></li></ul><ol start=\"3\"><li><p>tre</p></li></ol>");
    const bytes = await toEpub(
      { title: "T", author: "", language: "it", kind: "novel", chapters: [{ title: "Uno", depth: 0, scenes: [{ id: "s", title: "s", paragraphs }] }], storyboards: {}, words: 3 },
      epubDefault,
      { contents: "Indice", start: "Inizio", landmarks: "Punti", titlePage: "Frontespizio", summary: "" },
    );
    const ch = strFromU8(unzipSync(bytes)["OEBPS/text/ch-001.xhtml"]);
    expect(ch).toContain('<ul><li><p>a</p><p>a2</p></li></ul>\n<ol start="3"><li><p>tre</p></li></ol>');
  });
});

describe("the rich scene in Word", () => {
  it("writes headings, quotations, numbered and bulleted lists, a picture, a table and the marks", async () => {
    const { manuscriptDocx } = await import("./docx");
    const { presets } = await import("./layout");
    const { strFromU8, unzipSync } = await import("fflate");
    // A 1×1 PNG.
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const paragraphs = parseHtml(
      '<h2>Il porto</h2><p style="text-align: center"><u>u</u> <s>s</s> <mark>m</mark> <a href="https://x.org">a</a></p>' +
        `<blockquote><p>q</p></blockquote><ul><li><p>b</p></li></ul><ol><li><p>n</p></li></ol><hr><img src="${png}" alt="Molo">` +
        "<table><tbody><tr><th><p>A</p></th></tr><tr><td><p>1</p></td></tr></tbody></table>",
    );
    const blob = await manuscriptDocx(
      { title: "T", author: "A", language: "it", kind: "novel", chapters: [{ title: "Uno", depth: 0, scenes: [{ id: "s", title: "s", paragraphs }] }], storyboards: {}, words: 9 },
      Object.values(presets)[0],
      { by: "di", aboutWords: (n) => `${n}`, charsAndCartelle: () => "" },
    );
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    if (process.env.DOCX_OUT) (await import("node:fs")).writeFileSync(process.env.DOCX_OUT, files["word/document.xml"] && new Uint8Array(await blob.arrayBuffer()));
    const xml = strFromU8(files["word/document.xml"]);
    for (const tag of ['w:pStyle w:val="Heading2"', "<w:u ", "<w:strike/>", 'w:highlight w:val="yellow"', "<w:hyperlink", "<w:numPr>", "<w:tbl>", "<w:tblHeader/>", "<w:drawing>", 'w:jc w:val="center"'])
      expect(xml, tag).toContain(tag);
    expect(Object.keys(files).some((f) => f.startsWith("word/media/"))).toBe(true);
    expect(strFromU8(files["word/numbering.xml"])).toContain("w:numFmt");
  });
});
