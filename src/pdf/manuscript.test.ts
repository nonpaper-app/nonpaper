// @vitest-environment happy-dom
/** Manuscripts rebuilt from PDFs: the paragraphs must come back as they were written. */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { presets } from "../export/layout";
import { parseHtml, type ExportSource } from "../export/source";
import { importManuscript, rebuild, type Fragment } from "./manuscript";

const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const path = decodeURIComponent(new URL(String(url), "http://x").pathname).replace(/^\/@fs/, "");
    return new Response(readFileSync(path.startsWith(resolve("/")) && !path.startsWith("/node_modules") && !path.startsWith("/src") ? path : join(process.cwd(), path)));
  });
});
afterAll(() => void (globalThis.fetch = realFetch));

const SIZE = 10;
const LEAD = 14;
/** A line of the page: every letter is 5 points wide. */
const line = (text: string, x: number, y: number, more: Partial<Fragment> = {}): Fragment => ({ text, x, y, width: text.length * 5 * ((more.size ?? SIZE) / SIZE), size: SIZE, ...more });

interface Book {
  /** Characters in a line. */
  wide: number;
  lines: number;
  indent: number;
  /** Space between paragraphs, in points. */
  gap: number;
  left: (page: number) => number;
  head?: (page: number) => string;
}
/** Sets paragraphs on pages, breaking lines where the next word does not fit, as a word processor does. */
function set(paragraphs: string[], b: Book): Fragment[][] {
  const pages: Fragment[][] = [];
  let y = -1;
  const top = 560;
  const open = () => {
    pages.push(b.head ? [line(b.head(pages.length + 1), 150, 600), line(String(pages.length + 1), 200, 20)] : []);
    y = top;
  };
  for (const p of paragraphs) {
    let row = "";
    let first = true;
    const put = () => {
      if (y < top - b.lines * LEAD || y < 0) open();
      pages.at(-1)!.push(line(row, b.left(pages.length) + (first ? b.indent : 0), y));
      y -= LEAD;
      first = false;
      row = "";
    };
    for (const word of p.split(" ")) {
      if (row && row.length + word.length + 1 > b.wide - (first ? b.indent / 5 : 0)) put();
      row += (row ? " " : "") + word;
    }
    put();
    y -= b.gap;
  }
  return pages;
}

const words = "la bora arrivò prima dell’alba come un inquilino che non paga mentre il vaporetto restava fermo al molo con le luci spente".split(" ");
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sentence = () => {
  const s = Array.from({ length: 5 + Math.floor(rnd() * 14) }, () => words[Math.floor(rnd() * words.length)]).join(" ");
  return `${s[0].toUpperCase()}${s.slice(1)}.`;
};
const text = Array.from({ length: 60 }, (_, i) => (i % 4 === 1 ? `«${sentence()}»` : Array.from({ length: 1 + Math.floor(rnd() * 5) }, sentence).join(" ")));
const paragraphs = (r: ReturnType<typeof rebuild>) => r.chapters.flatMap((c) => c.scenes.flatMap((s) => s.paragraphs));

describe("PDFs with little or no text", () => {
  it("imports a short manuscript with selectable text", () => {
    const text = "La bora arrivò prima dell’alba.";
    const result = rebuild([[line(text, 50, 500)]], "Libro");
    expect(result.scanned).toBe(false);
    expect(paragraphs(result)).toEqual([text]);
  });

  it("still flags pages with no manuscript text", () => {
    const result = rebuild([[], [line("2", 200, 20)]], "Libro");
    expect(result.scanned).toBe(true);
    expect(paragraphs(result)).toEqual([]);
  });

  it("flags a scanned book with a few stray words", () => {
    const pages: Fragment[][] = Array.from({ length: 40 }, () => []);
    pages[0].push(line("Biblioteca civica di Trieste", 50, 300));
    expect(rebuild(pages, "Libro").scanned).toBe(true);
  });

  it("flags a file with a title and nothing else", () => {
    expect(rebuild([[line("Capitolo 1", 50, 500)]], "Libro").scanned).toBe(true);
  });
});

describe("paragraphs", () => {
  it("come back from a book with mirrored margins", () => {
    const r = rebuild(set(text, { wide: 60, lines: 30, indent: 15, gap: 0, left: (p) => (p % 2 ? 70 : 40) }), "Libro");
    expect(paragraphs(r)).toEqual(text);
  });
  it("come back from a text that is not justified, set apart by space", () => {
    const r = rebuild(set(text, { wide: 70, lines: 34, indent: 0, gap: 6, left: () => 60 }), "Libro");
    expect(paragraphs(r)).toEqual(text);
  });
  it("go on from one column to the next", () => {
    const one = set(text, { wide: 36, lines: 36, indent: 10, gap: 0, left: () => 40 });
    const pages: Fragment[][] = [];
    one.forEach((p, i) => (i % 2 ? pages.at(-1)!.push(...p.map((f) => ({ ...f, x: f.x + 210 }))) : pages.push([...p])));
    expect(paragraphs(rebuild(pages, "Libro"))).toEqual(text);
  });
});

describe("what is not the text", () => {
  it("takes away running heads that change with the chapter, and page numbers", () => {
    const heads = ["Il molo", "Il molo", "La tabaccheria", "La Lanterna", "La Lanterna", "Il porto"];
    const pages = set(text, { wide: 60, lines: 30, indent: 15, gap: 0, left: () => 50, head: (p) => heads[p % heads.length] });
    const r = rebuild(pages, "Libro");
    expect(paragraphs(r)).toEqual(text);
    expect(r.removedLines).toHaveLength(pages.length * 2);
  });
  it("keeps the number of a chapter, which is not the number of the page", () => {
    const pages = [1, 2, 3].flatMap((n) => {
      const ps = set(text.slice(0, 30), { wide: 60, lines: 28, indent: 15, gap: 0, left: () => 50 });
      ps[0].push(line(String(n), 200, 600));
      return ps;
    });
    pages.forEach((p, i) => p.push(line(String(i + 1), 200, 20)));
    const r = rebuild(pages, "Libro");
    expect(r.chapters.map((c) => c.title)).toEqual(["1", "2", "3"]);
    expect(r.removedLines).toHaveLength(pages.length);
  });
  it("puts footnotes back where their number is", () => {
    const full = "La bora arrivò prima dell’alba come un inquilino che non paga";
    const page = [
      ...Array.from({ length: 8 }, (_, i) => line(full, 50, 500 - i * LEAD)),
      line("e così restò", 50, 500 - 8 * LEAD),
      line("1", 110, 503.5 - 8 * LEAD, { size: 6 }),
      line(" per tutta la notte.", 113, 500 - 8 * LEAD),
      line("1. Vento di nord-est, che a Trie-", 50, 60, { size: 8 }),
      line("ste soffia d’inverno.", 50, 50, { size: 8 }),
    ];
    const r = rebuild([page], "Libro");
    const last = r.chapters[0].scenes[0].html!.at(-1)!;
    expect(last).toContain('e così restò<sup data-note="Vento di nord-est, che a Trieste soffia d’inverno."></sup> per tutta la notte.');
    expect(paragraphs(r).join(" ")).not.toContain("soffia");
  });
  it("loses nothing when a note has no number in the text", () => {
    const page = [...Array.from({ length: 8 }, (_, i) => line("La bora arrivò prima dell’alba come un inquilino", 50, 500 - i * LEAD)), line("3 Una nota rimasta sola.", 50, 60, { size: 8 })];
    expect(paragraphs(rebuild([page], "Libro")).join(" ")).toContain("Una nota rimasta sola.");
  });
});

it("keeps a raised number that has no note", () => {
  const page = [...Array.from({ length: 6 }, (_, i) => line("La bora arrivò prima dell’alba come un inquilino", 50, 500 - i * LEAD)), line("e così restò", 50, 416), line("4", 110, 419.5, { size: 6 }), line(" tutta la notte.", 113, 416)];
  expect(rebuild([page], "Libro").chapters[0].scenes[0].html!.join("")).toContain("restò<sup>4</sup> tutta");
});

it("gives a large first letter back to its word", () => {
  const full = "a bora arrivò prima dell’alba come un inquilino";
  const page = [line("L", 50, 472, { size: 36 }), line(full, 72, 500), line(full, 72, 486), line(full, 72, 472), ...Array.from({ length: 6 }, (_, i) => line("e nessuno in strada osava parlare del guardiano ora", 50, 458 - i * LEAD))];
  const r = rebuild([page], "Libro");
  expect(r.chapters).toHaveLength(1);
  expect(paragraphs(r)[0]).toMatch(/^La bora arrivò/);
});

it("joins words cut at the end of a line, but keeps the hyphen of a compound the book writes elsewhere", () => {
  const r = rebuild([[line("Il confine italo-austriaco era chiuso da giorni, e il treno italo-", 50, 500), line("austriaco di mezzanotte restava fermo nella notte di vento, fino al-", 50, 486), line("l’alba.", 50, 472)]], "Libro");
  expect(paragraphs(r)).toEqual(["Il confine italo-austriaco era chiuso da giorni, e il treno italo-austriaco di mezzanotte restava fermo nella notte di vento, fino all’alba."]);
});

it("reads back a book made by Nonpaper, with italics and notes", async () => {
  const html = text.map((p, i) => `<p>${i === 4 ? p.replace(/(\S+)\.$/, "<em>$1</em>.") : p}${i === 6 ? '<sup data-note="Una nota del libro."></sup>' : ""}</p>`).join("");
  const src: ExportSource = { title: "La bora", author: "Anna", language: "it", kind: "novel", storyboards: {}, words: 0, chapters: ["Uno", "Due"].map((title) => ({ title, depth: 0, scenes: [{ id: title, title, paragraphs: parseHtml(html) }] })) };
  const { manuscriptPdf } = await import("../export/manuscriptPdf");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const labels = { by: "di", aboutWords: String, charsAndCartelle: () => "", contents: "Indice", picture: "Immagine" };
  const bytes = await manuscriptPdf(src, { ...presets["book-14x21"] }, labels);
  const pdf = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false, fontExtraProperties: true }).promise;
  const r = await importManuscript(pdf as never, "Libro");
  const got = r.chapters.slice(-2).map((c) => c.scenes.flatMap((s) => s.paragraphs));
  expect(r.chapters.slice(-2).map((c) => c.title)).toEqual(["Uno", "Due"]);
  expect(got).toEqual([text, text]);
  expect(r.chapters.at(-1)!.scenes[0].html!.join("")).toMatch(/<em>\S+<\/em>\..*data-note="Una nota del libro\."/s);
});
