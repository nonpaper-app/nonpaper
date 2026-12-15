// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { toHtml } from "./html";
import { epubDefault } from "./layout";
import type { ExportSource } from "./source";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const src: ExportSource = {
  title: "Il guardiano del faro",
  author: "Anna Rossi",
  language: "it",
  kind: "novel",
  chapters: [
    {
      title: "Capitolo 1",
      depth: 0,
      scenes: [
        {
          id: "s1",
          title: "Il molo",
          paragraphs: [
            { runs: [{ text: "Arrivo" }], style: "h2" },
            {
              runs: [
                { text: "La bora " },
                { text: "arrivò", italic: true },
                { text: " e " },
                { text: "fischiò", bold: true },
                { text: ", " },
                { text: "forte", underline: true },
                { text: " " },
                { text: "piano", strike: true },
                { text: "." },
                { text: "", note: "Vento di nord-est." },
              ],
            },
            { runs: [{ text: "Primo punto" }], style: "bullet", depth: 0 },
            { runs: [{ text: "Secondo punto" }], style: "bullet", depth: 0 },
            { runs: [{ text: "Uno" }], style: "ordered", num: 1, depth: 0, marker: "a)" },
            { runs: [{ text: "Due" }], style: "ordered", num: 2, depth: 0, marker: "a)" },
            { runs: [{ text: "Chi va per mare." }], style: "quote" },
            { runs: [], style: "break" },
            { runs: [], picture: { src: PNG, alt: "Il faro" } },
            {
              runs: [],
              table: { header: true, rows: [[[{ text: "Nome" }], [{ text: "Età" }]], [[{ text: "Anna" }], [{ text: "40" }]]] },
            },
            { runs: [{ text: "Dettagli" }], style: "h3" },
          ],
        },
        { id: "s2", title: "La casa", paragraphs: [{ runs: [{ text: "Poi tornò a casa." }] }] },
      ],
    },
  ],
  storyboards: {},
  words: 20,
  noteLabels: { notes: "Note", bibliography: "Bibliografia" },
};

const labels = { contents: "Indice", start: "Inizio", cover: "Copertina" };

describe("HTML export", () => {
  const html = toHtml(src, epubDefault, labels);
  const doc = new DOMParser().parseFromString(html, "text/html");

  it("is one UTF-8 page in the book's language, with its stylesheet inline", () => {
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(doc.documentElement.getAttribute("lang")).toBe("it");
    expect(doc.querySelector("meta[charset]")?.getAttribute("charset")).toBe("utf-8");
    expect(doc.querySelector("style")?.textContent).toContain("hr.scene");
    expect(doc.querySelector("link")).toBeNull();
    expect(doc.querySelector("h1")?.textContent).toBe("Il guardiano del faro");
  });

  it("opens with a table of contents that links to the chapters", () => {
    const link = doc.querySelector("nav.toc a");
    expect(link?.textContent).toBe("Capitolo 1");
    expect(doc.getElementById(link!.getAttribute("href")!.slice(1))?.querySelector("h2")?.textContent).toBe("Capitolo 1");
  });

  it("keeps the marks, headings, quotation, lists and scene breaks", () => {
    expect(html).toContain("<em>arrivò</em>");
    expect(html).toContain("<strong>fischiò</strong>");
    expect(html).toContain("<u>forte</u>");
    expect(html).toContain("<s>piano</s>");
    expect(doc.querySelector("h3.inner")?.textContent).toBe("Arrivo");
    expect(doc.querySelector("h4.inner")?.textContent).toBe("Dettagli");
    expect(doc.querySelector("blockquote")?.textContent).toBe("Chi va per mare.");
    expect(doc.querySelectorAll("ul > li")).toHaveLength(2);
    const ol = doc.querySelector("ol.np-lower-alpha-paren");
    expect(ol?.getAttribute("type")).toBe("a");
    expect(ol?.querySelectorAll("li")).toHaveLength(2);
    expect(doc.querySelectorAll("hr.scene")).toHaveLength(2);
  });

  it("puts the notes at the end of the chapter, linked both ways", () => {
    const ref = doc.querySelector("a.noteref")!;
    const note = doc.getElementById(ref.getAttribute("href")!.slice(1))!;
    expect(note.textContent).toBe("1. Vento di nord-est.");
    expect(note.closest("section.notes")).not.toBeNull();
    expect(note.querySelector("a")?.getAttribute("href")).toBe(`#${ref.id}`);
  });

  it("embeds pictures as data: URLs and writes tables", () => {
    const img = doc.querySelector("figure img")!;
    expect(img.getAttribute("src")!.startsWith("data:image/png;base64,")).toBe(true);
    expect(img.getAttribute("alt")).toBe("Il faro");
    expect(doc.querySelector("thead th")?.textContent).toBe("Nome");
    expect(doc.querySelector("tbody td")?.textContent).toBe("Anna");
  });

  it("shows the cover first when there is one", () => {
    const withCover = toHtml(src, epubDefault, labels, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
    expect(withCover).toContain('<img src="data:image/jpeg;base64,/9j/2Q==" alt="Copertina">');
  });
});
