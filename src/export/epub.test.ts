import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { toEpub } from "./epub";
import { epubDefault } from "./layout";
import type { ExportSource } from "./source";

const src: ExportSource = {
  title: "Il guardiano del faro",
  author: "Anna Rossi",
  language: "it",
  kind: "novel",
  chapters: [{ title: "Capitolo 1", depth: 0, scenes: [{ id: "s1", title: "Il molo", paragraphs: [{ runs: [{ text: "La bora arrivò." }] }] }] }],
  storyboards: {},
  words: 3,
};
const labels = { contents: "Indice", start: "Inizio", landmarks: "Punti di riferimento", titlePage: "Frontespizio", summary: "Testo", cover: "Copertina" };
const layout = { ...epubDefault, font: "reader" as const };

describe("EPUB cover", () => {
  it("opens on the cover image when there is one", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const files = unzipSync(await toEpub(src, layout, labels, jpeg));
    const opf = strFromU8(files["OEBPS/content.opf"]);
    expect(files["OEBPS/images/cover.jpg"]).toEqual(jpeg);
    expect(opf).toContain('properties="cover-image"');
    expect(opf).toContain('<meta name="cover" content="cover-image"/>');
    expect(opf).toContain("schema:accessMode\">visual");
    expect(opf.indexOf('idref="cover"')).toBeLessThan(opf.indexOf('idref="titlepage"'));
    expect(strFromU8(files["OEBPS/text/cover.xhtml"])).toContain('alt="Copertina"');
  });

  it("has no cover entries without an image", async () => {
    const files = unzipSync(await toEpub(src, layout, labels));
    expect(Object.keys(files).some((f) => f.includes("cover"))).toBe(false);
    expect(strFromU8(files["OEBPS/content.opf"])).not.toContain("cover-image");
  });
});
