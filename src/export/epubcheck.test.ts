// @vitest-environment happy-dom
/**
 * EPUBs built from the sample project, as the app builds them: checked here for their shape, and,
 * when EPUB_OUT names a folder, written there for W3C epubcheck (CI: .github/workflows/epubcheck.yml).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { toEpub } from "./epub";
import { epubDefault, type EpubLayout } from "./layout";
import { chaptersOf, citedIn, type ExportSource } from "./source";
import { initialDocs, initialSections, projectTitle } from "../data/sample";

const out = process.env.EPUB_OUT;
const labels = { contents: "Indice", start: "Inizio", landmarks: "Punti di riferimento", titlePage: "Frontespizio", summary: "Testo", cover: "Copertina" };
const noteLabels = { notes: "Note", bibliography: "Bibliografia" };

// The fonts are Vite asset URLs: read them from the project folder, as the dev server would serve them.
const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const path = decodeURIComponent(new URL(String(url), "http://x").pathname).replace(/^\/@fs/, "");
    const file = path.startsWith(resolve("/")) && !path.startsWith("/node_modules") && !path.startsWith("/src") ? path : join(process.cwd(), path);
    return new Response(readFileSync(file));
  });
});
afterAll(() => void (globalThis.fetch = realFetch));

const manuscript = initialSections.find((s) => s.id === "manuscript")!.nodes;

function novel(): ExportSource {
  const chapters = chaptersOf(manuscript, initialDocs);
  return { title: projectTitle, author: "Anna Rossi", language: "it", kind: "novel", chapters, storyboards: {}, words: 1000, noteLabels };
}

function essay(): ExportSource {
  const docs = { ...initialDocs };
  const first = chaptersOf(manuscript, docs).flatMap((c) => c.scenes)[0].id;
  docs[first] =
    '<p>La bora<sup data-note="Vento di nord-est, oltre 150 km/h."></sup> ferma la città <span data-cite="slataper1912">(Slataper 1912)</span>.</p>' +
    '<p>Un porto franco<sup data-note="Fino al 1891." data-cite="ara1987"></sup> e una lingua di confine.</p>';
  const chapters = chaptersOf(manuscript, docs);
  return {
    ...novel(),
    kind: "essay",
    chapters,
    references: {
      slataper1912: { title: "Il mio Carso", citation: "(Slataper 1912)", bib: "Slataper, Scipio. 1912. <i>Il mio Carso</i>. Firenze: Libreria della Voce." },
      ara1987: { title: "Trieste", citation: "Ara e Magris 1987, 45.", bib: "Ara, Angelo, e Claudio Magris. 1987. <i>Trieste. Un'identità di frontiera</i>. Torino: Einaudi." },
    },
    cited: citedIn(chapters.flatMap((c) => c.scenes.map((s) => docs[s.id] ?? ""))),
  };
}

// epubcheck reads the image: a real JPEG (16×24, made with sips), not just its magic bytes.
const jpeg = Uint8Array.from(
  atob(
    "/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAEKADAAQAAAABAAAAGAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAGAAQAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A/Oeiiiv1Q/Mz/9D856KKK/VD8zP/2Q==",
  ),
  (c) => c.charCodeAt(0),
);

/** A scene with everything the editor can hold: lists, a quotation, a table, a picture, marks, links, alignment. */
function rich(): ExportSource {
  const docs = { ...initialDocs };
  const first = chaptersOf(manuscript, docs).flatMap((c) => c.scenes)[0].id;
  const pic = `data:image/jpeg;base64,${btoa(String.fromCharCode(...jpeg))}`;
  docs[first] =
    '<p style="text-align: center"><em>Trieste</em>, 1923</p><h2>Il porto</h2>' +
    '<p>Testo <u>sottolineato</u>, <s>barrato</s>, <mark>evidenziato</mark> e un <a href="https://it.wikipedia.org/wiki/Trieste">link</a>.</p>' +
    "<ul><li><p>primo</p><ul><li><p>dentro</p></li></ul></li><li><p>secondo</p></li></ul><ol start=\"3\"><li><p>tre</p></li></ol>" +
    "<blockquote><p>Una citazione.</p></blockquote><hr>" +
    `<img src="${pic}" alt="Il molo">` +
    "<table><tbody><tr><th><p>Nome</p></th><th><p>Età</p></th></tr><tr><td><p>Caterina</p></td><td><p>27</p></td></tr></tbody></table>";
  return { ...novel(), chapters: chaptersOf(manuscript, docs) };
}

const books: [string, () => ExportSource, EpubLayout, Uint8Array?][] = [
  ["rich-text", rich, epubDefault],
  ["novel-reader-font", novel, epubDefault],
  ["novel-cover-literata", novel, { ...epubDefault, font: "literata", dropCap: true, paragraphs: "spaced" }, jpeg],
  ["essay-notes-bibliography", essay, { ...epubDefault, font: "garamond" }],
];

describe("EPUBs of the sample project", () => {
  if (out) mkdirSync(out, { recursive: true });
  for (const [name, source, layout, cover] of books) {
    it(`builds ${name}`, async () => {
      const bytes = await toEpub(source(), layout, labels, cover);
      const files = unzipSync(bytes);
      expect(strFromU8(files.mimetype)).toBe("application/epub+zip");
      expect(Object.keys(files)[0]).toBe("mimetype");
      expect(strFromU8(files["OEBPS/content.opf"])).toContain(projectTitle);
      if (out) writeFileSync(join(out, `${name}.epub`), bytes);
    });
  }
});
