// @vitest-environment happy-dom
/** Indents, tab stops and page breaks set with the ruler, in every format. */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { toHtml } from "./html";
import { toLatex } from "./latex";
import { epubDefault, presets } from "./layout";
import { parseHtml, type ExportSource } from "./source";

const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const path = decodeURIComponent(new URL(String(url), "http://x").pathname).replace(/^\/@fs/, "");
    return new Response(readFileSync(path.startsWith(resolve("/")) && !path.startsWith("/node_modules") && !path.startsWith("/src") ? path : join(process.cwd(), path)));
  });
});
afterAll(() => void (globalThis.fetch = realFetch));

const html = `<p>Primo.</p>
<p style="margin-left: 2cm; margin-right: 1cm; text-indent: 0.5cm">Rientrato.</p>
<p data-tabs="3 10r" style="text-indent: 0cm"><span data-tab="">\t</span>Sinistra<span data-tab="">\t</span>Destra</p>
<p style="break-before: page"></p><p>Nuova.</p>`;
const src: ExportSource = {
  title: "Prova",
  author: "Anna",
  language: "it",
  kind: "novel",
  chapters: [{ title: "Uno", depth: 0, scenes: [{ id: "s", title: "S", paragraphs: parseHtml(html) }] }],
  storyboards: {},
  words: 5,
};
const layout = { ...presets.reading, titlePage: false, toc: false };
const labels = { by: "di", aboutWords: (n: number) => `${n}`, charsAndCartelle: () => "", contents: "Indice", picture: "Immagine" };

it("reads them from the page", () => {
  expect(parseHtml(html).map((p) => [p.runs.map((r) => r.text).join(""), p.direct])).toEqual([
    ["Primo.", undefined],
    ["Rientrato.", { left: 2, right: 1, firstLine: 0.5 }],
    ["\tSinistra\tDestra", { firstLine: 0, tabs: [{ at: 3, kind: "left" }, { at: 10, kind: "right" }] }],
    ["Nuova.", { newPage: true }],
  ]);
});

it("puts the words where they go in the PDF", async () => {
  const { manuscriptPdf } = await import("./manuscriptPdf");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: await manuscriptPdf(src, layout, labels), useWorkerFetch: false }).promise;
  const at: Record<string, { page: number; x: number; end: number }> = {};
  for (let i = 1; i <= doc.numPages; i++)
    for (const it of (await (await doc.getPage(i)).getTextContent()).items) if ("str" in it && it.str.trim()) at[it.str.trim()] = { page: i, x: it.transform[4], end: it.transform[4] + it.width };
  const cm = 72 / 2.54;
  const left = at["Primo."].x; // the first paragraph after a title has no indent in this layout
  const edge = at["Rientrato."].x - 2.5 * cm;
  expect(Math.abs(left - edge)).toBeLessThan(1.5 * cm);
  expect(at["Sinistra"].x - edge).toBeCloseTo(3 * cm, 0);
  expect(at["Destra"].end - edge).toBeCloseTo(10 * cm, 0);
  expect(at["Nuova."].page).toBe(at["Destra"].page + 1);
});

it("writes them in Word, OpenDocument, HTML and LaTeX", async () => {
  const { manuscriptDocx } = await import("./docx");
  const { toOdt } = await import("./odt");
  const docx = strFromU8(unzipSync(new Uint8Array(await (await manuscriptDocx(src, layout, labels)).arrayBuffer()))["word/document.xml"]);
  expect(docx).toMatch(/<w:ind [^>]*w:left="1134"/);
  expect(docx).toMatch(/<w:tab w:val="right" w:pos="5669"/);
  expect(docx).toContain("<w:tab/>");
  expect(docx).toMatch(/<w:pageBreakBefore\/>/);
  const odt = strFromU8(unzipSync(await toOdt(src, layout, labels))["content.xml"]);
  expect(odt).toContain('fo:margin-left="2cm"');
  expect(odt).toContain('<style:tab-stop style:position="10cm" style:type="right"/>');
  expect(odt).toContain("<text:tab/>Sinistra<text:tab/>Destra");
  expect(odt).toContain('fo:break-before="page"');
  const page = toHtml(src, epubDefault, { contents: "Indice", notes: "Note" } as never);
  expect(page).toContain("margin-left:2cm");
  expect(page).toContain("break-before:page");
  expect(page).not.toContain("\tSinistra");
  const { tex } = toLatex(src, layout, labels);
  expect(tex).toContain("{\\leftskip=2cm \\rightskip=1cm \\parindent=0.5cm Rientrato.\\par}");
  expect(tex).toContain("\\hspace*{1.25cm}Sinistra");
  expect(tex).toMatch(/\\clearpage\s+Nuova\./);
});
