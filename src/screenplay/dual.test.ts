// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { fountainToHtml, htmlToFountain } from "./fountain";
import { toFdx } from "../export/text";
import { parseHtml, type ExportSource } from "../export/source";

const fountain = `EST. MOLO - ALBA

CATERINA
Il vaporetto per Muggia?

BRUNO ^
Oggi no.
`;

describe("dual dialogue", () => {
  it("reads and writes Fountain's ^ after the cue", () => {
    const html = fountainToHtml(fountain);
    expect(html).toContain('<p data-sp="character" data-dual="true">BRUNO</p>');
    expect(htmlToFountain(html)).toContain("BRUNO ^\nOggi no.");
  });

  it("wraps both speeches in <DualDialogue> for Final Draft", () => {
    const src: ExportSource = {
      title: "T",
      author: "",
      language: "it",
      kind: "screenplay",
      chapters: [{ title: "", depth: 0, scenes: [{ id: "s", title: "s", paragraphs: parseHtml(fountainToHtml(fountain)) }] }],
      storyboards: {},
      words: 0,
    };
    const fdx = toFdx(src, { writtenBy: "di" }).replace(/>\s+</g, "><");
    expect(fdx).toContain(
      '<Paragraph><DualDialogue><Paragraph Type="Character"><Text>CATERINA</Text></Paragraph><Paragraph Type="Dialogue"><Text>Il vaporetto per Muggia?</Text></Paragraph><Paragraph Type="Character"><Text>BRUNO</Text></Paragraph><Paragraph Type="Dialogue"><Text>Oggi no.</Text></Paragraph></DualDialogue></Paragraph>',
    );
  });
});
