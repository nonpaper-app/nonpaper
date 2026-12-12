import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { withCoverPage } from "./coverPage";
import { manuscriptDocx } from "./docx";
import { presets } from "./layout";
import type { ExportSource } from "./source";

// A real cover JPEG (1,600 × 2,560), from the EPUB the Calibre test uses.
const jpeg = unzipSync(new Uint8Array(readFileSync(new URL("../../src-tauri/tests/fixture.epub", import.meta.url))))["OEBPS/images/cover.jpg"];

const src: ExportSource = {
  title: "Il guardiano del faro",
  author: "Anna Rossi",
  language: "it",
  kind: "novel",
  chapters: [{ title: "Capitolo 1", depth: 0, scenes: [{ id: "s1", title: "Il molo", paragraphs: [{ runs: [{ text: "La bora arrivò." }] }] }] }],
  storyboards: {},
  words: 3,
};
const labels = { by: "di", aboutWords: (n: number) => `circa ${n} parole`, charsAndCartelle: (c: number, k: number) => `${c} battute, ${k} cartelle` };

describe("cover as the first page", () => {
  it("adds a page of the same size to the PDF, with the cover on it", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([419.53, 595.28]);
    const out = await PDFDocument.load(await withCoverPage(await doc.save(), jpeg));
    expect(out.getPageCount()).toBe(2);
    expect(out.getPage(0).getSize()).toEqual(out.getPage(1).getSize());
    expect(out.getPage(0).node.Resources()?.toString()).toContain("XObject");
  });

  it("puts the cover on its own page before the title page of the DOCX", async () => {
    const blob = await manuscriptDocx(src, presets.cartella, labels, jpeg);
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const media = Object.keys(files).filter((f) => f.startsWith("word/media/"));
    expect(media).toHaveLength(1);
    expect(files[media[0]]).toEqual(jpeg);
    const xml = strFromU8(files["word/document.xml"]);
    expect(xml.indexOf("<w:drawing>")).toBeLessThan(xml.indexOf("Il guardiano del faro".toUpperCase()));
  });
});
