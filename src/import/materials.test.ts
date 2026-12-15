// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { importTextFile } from "./materials";
import { sanitizeHtml } from "./sanitize";
import { pageUrl, readPage } from "./webPage";

let n = 0;
const opts = (script = false) => ({ script, untitled: "Senza titolo", newId: (p: string) => `${p}-${++n}` });
const enc = (s: string) => new TextEncoder().encode(s);
const one = (name: string, text: string | Uint8Array) => {
  const r = importTextFile(name, typeof text === "string" ? enc(text) : text, opts())!;
  return { node: r.notes[0], html: r.docs[r.notes[0].id] };
};

describe("sanitizeHtml", () => {
  it("drops what runs or calls home, and keeps the text", () => {
    const html = sanitizeHtml(
      `<div onclick="x()">Sciolto <b>grassetto</b><script>alert(1)</script></div><p style="x" onmouseover="y">Ciao <a href="javascript:alert(1)">qui</a> e <a href="https://example.org/a?b=1&amp;c=2" target="_blank">là</a></p><img src="https://spia.example/p.gif"><iframe src="x"></iframe><svg onload="z"><text>no</text></svg><form><input value="q">modulo</form>`,
    );
    expect(html).toBe(`<p>Sciolto <strong>grassetto</strong></p><p>Ciao qui e <a href="https://example.org/a?b=1&amp;c=2">là</a></p>`);
  });

  it("is not fooled by odd schemes, nesting or attribute breakouts", () => {
    for (const bad of [`<a href="java\nscript:alert(1)">x</a>`, `<a href=" data:text/html,<script>1</script>">x</a>`, `<a href="file:///etc/passwd">x</a>`]) expect(sanitizeHtml(bad)).toBe("<p>x</p>");
    expect(sanitizeHtml(`<img alt='"><script>1</script>' src="data:image/png;base64,AAAA">`)).not.toContain("<script");
    expect(sanitizeHtml(`<img src="data:image/svg+xml;base64,AAAA">`)).toBe("");
  });

  it("keeps lists, quotations, headings and tables", () => {
    expect(sanitizeHtml("<h5>T</h5><ul><li>uno<ul><li>due</li></ul></li></ul><blockquote>c</blockquote><table><tr><td>1</td><td></td></tr></table>")).toBe(
      "<h3>T</h3><ul><li><p>uno</p><ul><li><p>due</p></li></ul></li></ul><blockquote><p>c</p></blockquote><table><tbody><tr><td><p>1</p></td><td></td></tr></tbody></table>",
    );
  });
});

describe("text files into Materials", () => {
  it("plain text: paragraphs at blank lines, or one per line", () => {
    expect(one("appunti.txt", "Prima riga\nancora\n\n<Seconda>").html).toBe("<p>Prima riga<br>ancora</p><p>&lt;Seconda&gt;</p>");
    expect(one("appunti.txt", "a\r\nb").html).toBe("<p>a</p><p>b</p>");
    expect(one("appunti.txt", "a").node).toMatchObject({ kind: "note", title: "appunti" });
  });

  it("reads old Windows text and UTF-16", () => {
    expect(one("a.txt", Uint8Array.from([0x70, 0x65, 0x72, 0x63, 0x68, 0xe9])).html).toBe("<p>perché</p>");
    expect(one("a.txt", Uint8Array.from([0xff, 0xfe, 0xe9, 0x00])).html).toBe("<p>é</p>");
  });

  it("Markdown and HTML, cleaned", () => {
    const md = one("note.md", "---\ntags: x\n---\n# Titolo\n\nUn *corsivo* e <script>alert(1)</script> basta.").html;
    expect(md).toContain("<h1>Titolo</h1>");
    expect(md).toContain("<em>corsivo</em>");
    expect(md).not.toContain("script");
    expect(one("p.html", "<html><head><title>T</title><style>p{}</style></head><body><p>Testo</p></body></html>").html).toBe("<p>Testo</p>");
  });

  it("RTF with accents", () => {
    expect(one("a.rtf", "{\\rtf1\\ansi\\ansicpg1252 Perch\\'e9 \\b no\\b0 ?}").html).toContain("Perché <strong>no</strong>?");
    expect(importTextFile("a.rtf", enc("non rtf"), opts())).toBeNull();
  });

  it("an OPML outline becomes folders and notes", () => {
    const r = importTextFile(
      "schema.opml",
      enc(`<?xml version="1.0"?><opml version="2.0"><head><title>Schema</title></head><body><outline text="Atto &lt;b&gt;primo&lt;/b&gt;" _note="La bora"><outline text="Scena" _note="Il molo"/></outline><outline text="Sito" htmlUrl="https://example.org/"/><outline text="Male" url="javascript:1"/></body></opml>`),
      opts(),
    )!;
    const [root] = r.notes;
    expect(root).toMatchObject({ kind: "folder", title: "Schema" });
    expect(root.children!.map((c) => [c.kind, c.title])).toEqual([["folder", "Atto primo"], ["note", "Sito"], ["note", "Male"]]);
    expect(root.children![0].synopsis).toBe("La bora");
    expect(r.docs[root.children![0].children![0].id]).toBe("<p>Il molo</p>");
    expect(r.docs[root.children![1].id]).toContain('href="https://example.org/"');
    expect(r.docs[root.children![2].id]).toBe("");
    expect(importTextFile("x.opml", enc("<opml><body>"), opts())).toBeNull();
  });
});

const FDX = `<?xml version="1.0"?><FinalDraft DocumentType="Script"><Content>
<Paragraph Type="Scene Heading"><Text>est. molo - alba</Text></Paragraph>
<Paragraph Type="Action"><Text>Caterina </Text><Text Style="Italic">aspetta.</Text></Paragraph>
<Paragraph><DualDialogue><Paragraph Type="Character"><Text>BRUNO</Text></Paragraph><Paragraph Type="Parenthetical"><Text>(piano)</Text></Paragraph><Paragraph Type="Dialogue"><Text>Vai.</Text></Paragraph><Paragraph Type="Character"><Text>CATERINA</Text></Paragraph><Paragraph Type="Dialogue"><Text>No.</Text></Paragraph></DualDialogue></Paragraph>
<Paragraph Type="Scene Heading"><Text>INT. LANTERNA - NOTTE</Text></Paragraph></Content></FinalDraft>`;

describe("scripts", () => {
  it("Final Draft becomes scenes in a script project", () => {
    const r = importTextFile("film.fdx", enc(FDX), opts(true))!;
    expect(r.notes).toEqual([]);
    expect(r.scenes.map((s) => s.title)).toEqual(["EST. MOLO - ALBA", "INT. LANTERNA - NOTTE"]);
    const first = r.docs[r.scenes[0].id];
    expect(first).toContain('<p data-sp="action">Caterina aspetta.</p>');
    expect(first).toContain('<p data-sp="parenthetical">piano</p>');
    expect(first).toContain('<p data-sp="character" data-dual="true">CATERINA</p>');
  });

  it("is a note to read elsewhere", () => {
    const r = importTextFile("film.fdx", enc(FDX), opts())!;
    expect(r.scenes).toEqual([]);
    expect(r.docs[r.notes[0].id]).toContain("<h3>est. molo - alba</h3><p>Caterina aspetta.</p><p><strong>BRUNO</strong></p><p><em>(piano)</em></p>");
    expect(r.docs[r.notes[0].id]).not.toContain("data-sp");
  });

  it("Fountain: the title page stays out, text before the first heading is kept", () => {
    const r = importTextFile("film.fountain", enc("Title: Il faro\nAuthor: Anna\n\nBuio.\n\nEST. MOLO - ALBA\n\nVento.\n"), opts(true))!;
    expect(r.scenes.map((s) => s.title)).toEqual(["film", "EST. MOLO - ALBA"]);
    expect(Object.values(r.docs).join("")).not.toContain("Anna");
  });
});

describe("web pages", () => {
  it("accepts addresses, not other text", () => {
    expect(pageUrl("www.example.org/bora")).toBe("https://www.example.org/bora");
    expect(pageUrl(" https://example.org/a ")).toBe("https://example.org/a");
    for (const no of ["", "due parole", "javascript:alert(1)", "file:///x", "ciao", "mailto:a@b.it"]) expect(pageUrl(no)).toBeNull();
  });

  it("keeps the title and the main text", () => {
    const long = "La bora soffia da est-nord-est. ".repeat(10);
    const p = readPage(
      `<html><head><title>Bora | Sito</title><meta property="og:title" content="La bora"></head><body><nav><p>${long}</p></nav><article><h2>Vento</h2><p>${long}<a href="/raffica">raffica</a></p><script>x</script></article><footer>(c)</footer></body></html>`,
      "https://example.org/bora",
    );
    expect(p.title).toBe("La bora");
    expect(p.html.startsWith("<h2>Vento</h2><p>La bora soffia")).toBe(true);
    expect(p.html).toContain('<a href="https://example.org/raffica">raffica</a>');
    expect(p.html).not.toMatch(/script|\(c\)/);
  });

  it("finds the text in a page that does not mark it", () => {
    const p = readPage(`<body><div><p>Menu</p></div><div><p>Un testo più lungo.</p><p>E il seguito.</p></div></body>`, "https://example.org/");
    expect(p).toMatchObject({ title: "example.org", html: "<p>Un testo più lungo.</p><p>E il seguito.</p>" });
  });
});
