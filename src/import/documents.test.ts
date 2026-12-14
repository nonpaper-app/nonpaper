// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  Document,
  FootnoteReferenceRun,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import { strToU8, zipSync } from "fflate";
import { importDocx } from "./docx";
import { importOdt } from "./odt";

const docxOf = async (doc: Document) =>
  new Uint8Array(await Packer.toArrayBuffer(doc));

describe("Word import", () => {
  it("takes chapters from headings, scenes from breaks, and keeps italics and footnotes", async () => {
    const doc = new Document({
      footnotes: { 1: { children: [new Paragraph("Era il 1921.")] } },
      sections: [
        {
          children: [
            new Paragraph({
              text: "Il guardiano del faro",
              heading: HeadingLevel.TITLE,
            }),
            new Paragraph({
              text: "Capitolo primo",
              heading: HeadingLevel.HEADING_1,
            }),
            new Paragraph({
              children: [
                new TextRun("La bora soffiava da tre giorni sul "),
                new TextRun({ text: "molo Audace", italics: true }),
                new TextRun("."),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun("Bruno contò le barche"),
                new FootnoteReferenceRun(1),
                new TextRun(" una per una."),
              ],
            }),
            new Paragraph("* * *"),
            new Paragraph({
              children: [
                new TextRun({ text: "Di sera", bold: true }),
                new TextRun(" la tabaccheria chiudeva presto."),
              ],
            }),
            new Paragraph({
              text: "Capitolo secondo",
              heading: HeadingLevel.HEADING_1,
            }),
            new Paragraph("Il mattino dopo il mare era fermo."),
          ],
        },
      ],
    });
    const r = importDocx(await docxOf(doc), "racconto");
    expect(r.title).toBe("Il guardiano del faro");
    expect(r.styled).toBe(true);
    expect(r.chapters.map((c) => c.title)).toEqual([
      "Capitolo primo",
      "Capitolo secondo",
    ]);
    expect(r.chapters[0].scenes).toHaveLength(2);
    const [first, second] = r.chapters[0].scenes;
    expect(first.html![0]).toBe(
      "La bora soffiava da tre giorni sul <em>molo Audace</em>.",
    );
    expect(first.html![1]).toBe(
      'Bruno contò le barche<sup data-note="Era il 1921."></sup> una per una.',
    );
    expect(first.paragraphs[1]).toBe("Bruno contò le barche una per una.");
    expect(second.html![0]).toBe(
      "<strong>Di sera</strong> la tabaccheria chiudeva presto.",
    );
    expect(first.title).toBe("La bora soffiava da tre…");
    expect(r.footnotes).toBe(1);
    expect(r.words).toBe(
      r.chapters.flatMap((c) => c.scenes).reduce((n, s) => n + s.words, 0),
    );
  });

  it("uses a second heading level for scene titles, and «Capitolo» lines when there are no styles", async () => {
    const styled = importDocx(
      await docxOf(
        new Document({
          sections: [
            {
              children: [
                new Paragraph({ text: "Uno", heading: HeadingLevel.HEADING_1 }),
                new Paragraph({
                  text: "Il molo",
                  heading: HeadingLevel.HEADING_2,
                }),
                new Paragraph("Testo della prima scena."),
                new Paragraph({
                  text: "La tabaccheria",
                  heading: HeadingLevel.HEADING_2,
                }),
                new Paragraph("Testo della seconda."),
              ],
            },
          ],
        }),
      ),
      "x",
    );
    expect(styled.chapters[0].scenes.map((s) => s.title)).toEqual([
      "Il molo",
      "La tabaccheria",
    ]);

    const plain = importDocx(
      await docxOf(
        new Document({
          sections: [
            {
              children: [
                "Capitolo 1",
                "Prima frase.",
                "",
                "Capitolo 2",
                "Seconda frase.",
              ].map((t) => new Paragraph(t)),
            },
          ],
        }),
      ),
      "Racconto",
    );
    expect(plain.styled).toBe(false);
    expect(plain.chapters.map((c) => [c.title, c.scenes.length])).toEqual([
      ["Capitolo 1", 1],
      ["Capitolo 2", 1],
    ]);
  });

  it("puts a story with no chapters in one chapter named after the file", async () => {
    const r = importDocx(
      await docxOf(
        new Document({
          sections: [{ children: [new Paragraph("Solo una scena.")] }],
        }),
      ),
      "Racconto breve",
    );
    expect(r.chapters).toHaveLength(1);
    expect(r.chapters[0].title).toBe("Racconto breve");
  });

  it("rejects a file that is not a Word document", () => {
    expect(() => importDocx(zipSync({ "a.txt": strToU8("x") }), "x")).toThrow();
  });
});

describe("OpenDocument import", () => {
  const ns =
    'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"';
  const odt = (body: string, auto = "", styles = "") =>
    zipSync({
      mimetype: strToU8("application/vnd.oasis.opendocument.text"),
      "content.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${ns}><office:automatic-styles>${auto}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`,
      ),
      "styles.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${ns}><office:styles>${styles}</office:styles></office:document-styles>`,
      ),
    });

  it("reads headings, italics from automatic styles, spaces and footnotes", () => {
    const r = importOdt(
      odt(
        `<text:p text:style-name="Title">Il faro</text:p>
         <text:h text:outline-level="1">Capitolo primo</text:h>
         <text:p>La bora sul <text:span text:style-name="T1">molo</text:span>.<text:s text:c="2"/>Bruno<text:note text:note-class="footnote"><text:note-citation>1</text:note-citation><text:note-body><text:p>Nel 1921.</text:p></text:note-body></text:note> guardava.</text:p>
         <text:p>⁂</text:p>
         <text:list><text:list-item><text:p>Seconda scena.</text:p></text:list-item></text:list>
         <text:h text:outline-level="1">Capitolo secondo</text:h>
         <text:p text:style-name="P1">Tutto in corsivo.</text:p>`,
        `<style:style style:name="T1" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
         <style:style style:name="P1" style:family="paragraph" style:parent-style-name="Text_20_body"><style:text-properties fo:font-style="italic"/></style:style>`,
        `<style:style style:name="Title" style:family="paragraph"/>`,
      ),
      "x",
    );
    expect(r.title).toBe("Il faro");
    expect(r.chapters.map((c) => c.title)).toEqual([
      "Capitolo primo",
      "Capitolo secondo",
    ]);
    expect(r.chapters[0].scenes).toHaveLength(2);
    expect(r.chapters[0].scenes[0].html![0]).toBe(
      'La bora sul <em>molo</em>.  Bruno<sup data-note="Nel 1921."></sup> guardava.',
    );
    expect(r.chapters[0].scenes[1].paragraphs).toEqual(["Seconda scena."]);
    expect(r.chapters[1].scenes[0].html![0]).toBe("<em>Tutto in corsivo.</em>");
    expect(r.footnotes).toBe(1);
  });
});
