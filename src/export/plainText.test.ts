import { describe, expect, it } from "vitest";
import { toPlainText } from "./plainText";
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

describe("plain text export", () => {
  const txt = toPlainText(src, { picture: "Immagine" });
  const lines = txt.split("\n");

  it("writes the title page and chapter titles in capitals", () => {
    expect(txt.startsWith("Il guardiano del faro\nAnna Rossi\n")).toBe(true);
    expect(txt).toContain("\nCAPITOLO 1\n\nArrivo\n");
    expect(txt).not.toContain("\r");
    expect(txt.endsWith("\n")).toBe(true);
  });

  it("drops the marks and numbers the notes, with the notes at the end of the chapter", () => {
    expect(txt).toContain("La bora arrivò e fischiò, forte piano.[1]");
    expect(txt).toMatch(/\nNOTE\n\n\[1\] Vento di nord-est\.\n$/);
  });

  it("writes lists with their markers, one item a line", () => {
    expect(txt).toContain("• Primo punto\n• Secondo punto\n\na) Uno\nb) Due\n");
  });

  it("indents quotations and centres scene breaks", () => {
    expect(lines).toContain("    Chi va per mare.");
    const breaks = lines.filter((l) => l.trim() === "*  *  *");
    // The break inside the scene and the one between the two scenes.
    expect(breaks).toHaveLength(2);
    expect(breaks[0].startsWith("   ")).toBe(true);
  });

  it("writes pictures as their description and tables as tab-separated rows", () => {
    expect(lines).toContain("[Immagine: Il faro]");
    expect(txt).toContain("Nome\tEtà\nAnna\t40");
  });
});
