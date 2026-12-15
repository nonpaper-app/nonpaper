// @vitest-environment happy-dom
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { startOwn } from "../screenplay/own";
import { scriptSamples } from "../data/sampleScreenplay";
import type { ScriptFormat } from "../screenplay/formats";
import { toFountain } from "./text";
import { castOf, layoutScript, type ScriptLabels } from "./scriptLayout";
import { paginateScript, scriptPdf } from "./scriptPdf";
import { scriptDocx } from "./scriptDocx";
import type { Fonts } from "./pdf";
import { chaptersOf, type ExportSource } from "./source";

// The fonts come from disk here, not from the web server.
vi.stubGlobal("fetch", async (url: string) => {
  const path = url.startsWith("/@fs") ? url.slice(4) : `${process.cwd()}${url}`;
  const b = readFileSync(path.split("?")[0]);
  return { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
});

const it_: ScriptLabels = { writtenBy: "scritto da", contd: "CONT.", cast: "Personaggi", sound: "SUONO", music: "MUSICA", panel: "Vignetta", page: "PAGINA", panels: (n) => `${n} vignette`, duration: (t) => `Durata: circa ${t}` };
const sample = (format: ScriptFormat, language = "it"): ExportSource => {
  const s = scriptSamples[format]!;
  return { title: s.title, author: "Anna Rossi", language, kind: "screenplay", scriptFormat: format, chapters: chaptersOf(s.sections[0].nodes, s.docs), storyboards: {}, words: 0 };
};
const p = (el: string, t: string) => `<p data-sp="${el}">${t}</p>`;
const made = (format: ScriptFormat, html: string, language = "it"): ExportSource => ({
  ...sample("stage", language),
  scriptFormat: format,
  chapters: chaptersOf([{ id: "a", kind: "scene", title: "Uno" }], { a: html }),
});
const radioHtml =
  p("heading", "Scena 1. Interno notte, il faro") + p("action", "Vento, una porta che sbatte") + p("character", "Bruno") + p("parenthetical", "a bassa voce") + p("dialogue", "C'è nessuno?") + p("transition", "Musica: un violoncello, lontano") + p("character", "Caterina (fuori campo)") + p("dialogue", "Undici minuti. Li ho contati uno per uno, dalla finestra, con la candela in mano.");
const texts = (src: ExportSource) => layoutScript(src, "a4", it_).blocks.map((b) => b.cells.map((c) => c.runs.map((r) => r.text).join("")).join(" | "));

describe("scripts for stage, radio and comics", () => {
  it("puts an Italian name at the start of the line and an English one centred above it", () => {
    expect(texts(sample("stage"))).toContain("BRUNO (dalla porta, il cappello in mano) È aperto?");
    const en = layoutScript(sample("stage", "en"), "letter", it_).blocks;
    const name = en.findIndex((b) => b.cells[0].runs[0].text === "BRUNO");
    expect(en[name]).toMatchObject({ align: "center", keepNext: true });
    expect(en[name + 1].cells[0].runs.map((r) => r.text).join("")).toBe("(dalla porta, il cappello in mano) È aperto?");
  });

  it("lists the characters once, without what is in brackets", () => {
    expect(castOf(made("radio", radioHtml + p("character", "CATERINA") + p("dialogue", "Sì.")))).toEqual(["BRUNO", "CATERINA"]);
  });

  it("numbers radio lines and underlines sound and music", () => {
    const src = made("radio", radioHtml);
    expect(texts(src).slice(1)).toEqual([
      "1. | SUONO: | VENTO, UNA PORTA CHE SBATTE",
      "2. | BRUNO: | (a bassa voce) C'è nessuno?",
      "3. | MUSICA: | UN VIOLONCELLO, LONTANO",
      "4. | CATERINA (FUORI CAMPO): | Undici minuti. Li ho contati uno per uno, dalla finestra, con la candela in mano.",
    ]);
    expect(layoutScript(src, "a4", it_).blocks[1].cells[2].runs[0].underline).toBe(true);
  });

  it("gives each comic page its sheet, its panels and its numbered lettering", () => {
    const blocks = layoutScript(sample("comic"), "a4", it_).blocks;
    const all = texts(sample("comic"));
    expect(all[0]).toBe("PAGINA 1 (3 vignette)");
    expect(all).toContain("Vignetta 2. La stessa inquadratura. La Lanterna è spenta.");
    expect(all).toContain("2 | CATERINA: | (sussurrando) Uno. Due. Tre...");
    const second = all.indexOf("PAGINA 2 (2 vignette)");
    expect(blocks[second].page).toBe(true);
    expect(all[second + 1]).toMatch(/^Vignetta 1\. /); // the count starts again
    expect(all[second + 2]).toBe("1 | SFX: | SBAM!");
  });

  it("counts a panel with nothing written in it", () => {
    expect(texts(made("comic", p("heading", "PAGINA 1") + p("panel", "") + p("panel", "Il molo.")))[0]).toBe("PAGINA 1 (2 vignette)");
  });

  it("writes a monologue without names, with its running time", () => {
    const l = layoutScript(sample("monologue"), "a4", it_);
    expect(l.note).toMatch(/^Durata: circa 0:\d\d$/);
    expect(l.cast).toBeUndefined();
    expect(texts(sample("monologue"))[1]).toMatch(/^\(pausa\) Il primo durava/);
  });

  it("never leaves a name alone at the foot of a page, nor loses a line", () => {
    const stub = { widthOfTextAtSize: (s: string, size: number) => s.length * 0.5 * size } as unknown as Fonts["regular"];
    const fonts: Fonts = { regular: stub, italic: stub, bold: stub, boldItalic: stub };
    const words = Array(45).fill("parola").join(" ");
    const src = made("stage", Array.from({ length: 40 }, (_, i) => p("character", i % 2 ? "BRUNO" : "ANNA") + p("dialogue", words)).join(""), "en");
    const pages = paginateScript(layoutScript(src, "a4", it_), "a4", fonts);
    const flat = pages.map((pg) => pg.map((r) => r.map((x) => x.line.map((y) => y.text).join("")).join("")));
    expect(flat.length).toBeGreaterThan(2);
    for (const pg of flat) expect(pg.at(-1)).toMatch(/parola/);
    expect(flat.flat().join(" ").match(/parola/g)).toHaveLength(40 * 45);
    expect(flat.slice(1).some((pg) => /CONT\./.test(pg[0]))).toBe(true);
  });

  it("makes a PDF and a DOCX of each format, and Fountain", async () => {
    const out = process.env.SCRIPT_OUT;
    if (out) mkdirSync(out, { recursive: true });
    const sources = { stage: sample("stage"), stageEn: sample("stage", "en"), monologue: sample("monologue"), radio: made("radio", radioHtml), comic: sample("comic") };
    for (const [name, src] of Object.entries(sources)) {
      const pdf = await scriptPdf(src, { paper: "a4", titlePage: true, labels: it_ });
      expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(1);
      const bytes = new Uint8Array(await (await scriptDocx(src, { paper: "a4", titlePage: true, labels: it_ })).arrayBuffer());
      const xml = strFromU8(unzipSync(bytes)["word/document.xml"]);
      expect(xml).toContain(src.title.toUpperCase());
      if (name === "radio") expect(xml).toContain('<w:u w:val="single"/>');
      if (name === "comic") expect(xml).toContain("<w:pageBreakBefore/>");
      if (out) {
        writeFileSync(`${out}/${name}.pdf`, pdf);
        writeFileSync(`${out}/${name}.docx`, bytes);
      }
    }
    const fountain = toFountain(sources.comic, scriptSamples.comic!.docs, it_);
    expect(fountain).toContain("\n### La stessa inquadratura. La Lanterna è spenta.\n");
  });
});

it("draws a format of the writer's own in PDF and Word", async () => {
  const own = startOwn("film", "Mio");
  own.elements.heading = { ...own.elements.heading!, prefix: "Scena #. " };
  own.elements.transition = { ...own.elements.transition!, italic: true };
  const src: ExportSource = { ...made("film", p("heading", "Int. faro") + p("action", "Buio.") + p("character", "Ada") + p("parenthetical", "piano") + p("dialogue", "Vieni qui, che il vento porta via tutto, anche le parole dette a bassa voce.") + p("transition", "Stacco su:")), ownScript: own };
  const o = { paper: "a4" as const, titlePage: false, labels: it_ };
  const pdf = await scriptPdf(src, o);
  expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  if (process.env.SCRIPT_OUT) {
    mkdirSync(process.env.SCRIPT_OUT, { recursive: true });
    writeFileSync(`${process.env.SCRIPT_OUT}/own.pdf`, pdf);
  }
  const xml = strFromU8(unzipSync(new Uint8Array(await (await scriptDocx(src, o)).arrayBuffer()))["word/document.xml"]);
  expect(xml).toContain("SCENA 1. ");
  expect(xml).toContain('w:jc w:val="right"');
});
