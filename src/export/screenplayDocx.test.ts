import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { screenplayDocx } from "./screenplayDocx";
import type { ExportSource } from "./source";

const src: ExportSource = {
  title: "Il guardiano del faro",
  author: "Anna Rossi",
  language: "it",
  kind: "screenplay",
  chapters: [
    {
      title: "",
      depth: 0,
      scenes: [
        {
          id: "s1",
          title: "EST. MOLO - ALBA",
          paragraphs: [
            { el: "heading", runs: [{ text: "Est. molo - alba" }] },
            { el: "character", runs: [{ text: "Caterina" }] },
            { el: "dialogue", runs: [{ text: "Il vaporetto per Muggia?" }] },
            { el: "character", dual: true, runs: [{ text: "Bruno" }] },
            { el: "dialogue", runs: [{ text: "Oggi no." }] },
            { el: "transition", runs: [{ text: "Stacco su:" }] },
          ],
        },
      ],
    },
  ],
  storyboards: {},
  words: 0,
};

describe("screenplay DOCX", () => {
  it("lays out elements by indent, dual dialogue in a two-column table, numbers from page 2", async () => {
    const blob = await screenplayDocx(src, { paper: "a4", titlePage: true, sceneNumbers: true, labels: { writtenBy: "di" } });
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const xml = strFromU8(files["word/document.xml"]);
    expect(xml).toContain("1  EST. MOLO - ALBA");
    expect(xml.match(/<w:tc>/g)).toHaveLength(2);
    expect(xml.indexOf("CATERINA")).toBeLessThan(xml.indexOf("BRUNO"));
    expect(xml).toContain('<w:jc w:val="right"/>');
    expect(xml).toContain("<w:titlePg/>");
    expect(Object.keys(files).some((f) => /word\/header\d\.xml/.test(f) && strFromU8(files[f]).includes("PAGE"))).toBe(true);
  });
});
