// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { toOdt } from "./odt";
import { presets } from "./layout";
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

const labels = { by: "di", aboutWords: (n: number) => `circa ${n} parole`, charsAndCartelle: () => "" };

// happy-dom finds namespaced elements by their qualified name ("text:h"), not by namespace.
/** The first local file header of the zip: its name and compression method. */
function firstEntry(zip: Uint8Array) {
  const view = new DataView(zip.buffer, zip.byteOffset);
  const nameLength = view.getUint16(26, true);
  const extraLength = view.getUint16(28, true);
  const name = strFromU8(zip.subarray(30, 30 + nameLength));
  const data = strFromU8(zip.subarray(30 + nameLength + extraLength, 30 + nameLength + extraLength + view.getUint32(18, true)));
  return { name, method: view.getUint16(8, true), data };
}
const parse = (xml: string) => {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
  return doc;
};

describe("ODT export", async () => {
  const zip = await toOdt(src, presets["book-14x21"], labels);
  const files = unzipSync(zip);
  const content = strFromU8(files["content.xml"]);
  const styles = strFromU8(files["styles.xml"]);

  it("starts with the mimetype, stored uncompressed", () => {
    expect(firstEntry(zip)).toEqual({ name: "mimetype", method: 0, data: "application/vnd.oasis.opendocument.text" });
  });

  it("has well-formed XML and a manifest listing every part", () => {
    for (const f of ["content.xml", "styles.xml", "meta.xml", "META-INF/manifest.xml"]) parse(strFromU8(files[f]));
    const manifest = strFromU8(files["META-INF/manifest.xml"]);
    for (const f of Object.keys(files).filter((f) => f !== "mimetype" && !f.startsWith("META-INF"))) expect(manifest).toContain(`manifest:full-path="${f}"`);
    expect(strFromU8(files["meta.xml"])).toContain("<dc:title>Il guardiano del faro</dc:title>");
  });

  it("follows the print layout", () => {
    expect(styles).toContain('fo:page-width="140mm" fo:page-height="210mm"');
    expect(styles).toContain('style:page-usage="mirrored"');
    expect(styles).toContain("style:font-name=\"EB Garamond\" fo:font-size=\"11pt\"");
    expect(styles).toContain('fo:line-height="14.5pt" fo:text-align="justify" fo:text-indent="13.2pt"');
    expect(styles).toContain('fo:language="it" fo:country="IT"');
  });

  it("uses named styles for headings, quotations, body and lists", () => {
    const doc = parse(content);
    const headings = [...doc.getElementsByTagName("text:h")].map((h) => [h.textContent, h.getAttribute("text:outline-level")]);
    expect(headings).toEqual([["Capitolo 1", "1"], ["Arrivo", "2"], ["Dettagli", "3"]]);
    expect(content).toContain('text:style-name="Quotations">Chi va per mare.');
    for (const s of ["Text_20_body", "First_20_Paragraph", "Heading_20_1", "Heading_20_2", "Heading_20_3", "Quotations", "List_20_Bullet"]) expect(styles).toContain(`style:name="${s}"`);
    const lists = [...doc.getElementsByTagName("text:list")];
    expect(lists.map((l) => l.getAttribute("text:style-name"))).toEqual(["List_20_Bullet", "List_11"]);
    expect(lists.map((l) => l.getElementsByTagName("text:list-item").length)).toEqual([2, 2]);
    // List_11 is the "a)" marker: lower-case letters with a bracket.
    expect(styles).toMatch(/style:name="List_11" style:display-name="List a\)"><text:list-level-style-number text:level="1" style:num-format="a" style:num-suffix="\)"/);
  });

  it("keeps the marks and makes notes real footnotes", () => {
    const doc = parse(content);
    const auto = (text: string) => {
      const span = [...doc.getElementsByTagName("text:span")].find((s) => s.textContent === text)!;
      return content.match(new RegExp(`style:name="${span.getAttribute("text:style-name")}" style:family="text"><style:text-properties ([^/]*)/>`))![1];
    };
    expect(auto("arrivò")).toContain('fo:font-style="italic"');
    expect(auto("fischiò")).toContain('fo:font-weight="bold"');
    expect(auto("forte")).toContain('style:text-underline-style="solid"');
    expect(auto("piano")).toContain('style:text-line-through-style="solid"');
    const note = doc.getElementsByTagName("text:note")[0];
    expect(note.getAttribute("text:note-class")).toBe("footnote");
    expect(note.getElementsByTagName("text:note-body")[0].textContent).toBe("Vento di nord-est.");
  });

  it("stores pictures, writes tables and scene breaks", () => {
    expect(files["Pictures/pic-1.png"]).toBeDefined();
    expect(content).toContain('xlink:href="Pictures/pic-1.png"');
    expect(content).toContain("<svg:title>Il faro</svg:title>");
    expect(content).toContain('table:number-columns-repeated="2"');
    expect(content).toContain("<table:table-header-rows>");
    expect(content.match(/text:style-name="Scene_20_Break">\* \* \*/g)).toHaveLength(2);
  });

  it("puts the cover on a page of its own", async () => {
    const withCover = unzipSync(await toOdt(src, presets.shunn, labels, new Uint8Array([0xff, 0xd8, 0xff, 0xd9])));
    expect(withCover["Pictures/cover.jpg"]).toBeDefined();
    expect(strFromU8(withCover["META-INF/manifest.xml"])).toContain("Pictures/cover.jpg");
    parse(strFromU8(withCover["content.xml"]));
    parse(strFromU8(withCover["styles.xml"]));
  });
});
