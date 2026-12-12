import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import courierRegular from "@fontsource/courier-prime/files/courier-prime-latin-400-normal.woff?url";
import courierItalic from "@fontsource/courier-prime/files/courier-prime-latin-400-italic.woff?url";
import courierBold from "@fontsource/courier-prime/files/courier-prime-latin-700-normal.woff?url";
import courierBoldItalic from "@fontsource/courier-prime/files/courier-prime-latin-700-italic.woff?url";
import literataRegular from "@fontsource/literata/files/literata-latin-400-normal.woff?url";
import literataItalic from "@fontsource/literata/files/literata-latin-400-italic.woff?url";
import literataBold from "@fontsource/literata/files/literata-latin-700-normal.woff?url";
import literataBoldItalic from "@fontsource/literata/files/literata-latin-700-italic.woff?url";
import garamondRegular from "@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff?url";
import garamondItalic from "@fontsource/eb-garamond/files/eb-garamond-latin-400-italic.woff?url";
import garamondBold from "@fontsource/eb-garamond/files/eb-garamond-latin-700-normal.woff?url";
import garamondBoldItalic from "@fontsource/eb-garamond/files/eb-garamond-latin-700-italic.woff?url";
import quattroRegular from "@fontsource/ia-writer-quattro/files/ia-writer-quattro-latin-400-normal.woff?url";
import quattroItalic from "@fontsource/ia-writer-quattro/files/ia-writer-quattro-latin-400-italic.woff?url";
import quattroBold from "@fontsource/ia-writer-quattro/files/ia-writer-quattro-latin-700-normal.woff?url";
import quattroBoldItalic from "@fontsource/ia-writer-quattro/files/ia-writer-quattro-latin-700-italic.woff?url";
import type { FontId } from "./layout";
import type { Run } from "./source";

/** Small layout helpers on top of pdf-lib: fonts, paper, word wrapping with styles, justified lines. */

export type Paper = "a4" | "letter";
export const paperSize: Record<Paper, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };
export const inch = 72;
export const ink = rgb(0.1, 0.1, 0.1);
export const grey = rgb(0.45, 0.45, 0.45);

export interface Fonts {
  regular: PDFFont;
  italic: PDFFont;
  bold: PDFFont;
  boldItalic: PDFFont;
}

export const fontFiles: Record<FontId, readonly [string, string, string, string]> = {
  courier: [courierRegular, courierItalic, courierBold, courierBoldItalic],
  literata: [literataRegular, literataItalic, literataBold, literataBoldItalic],
  garamond: [garamondRegular, garamondItalic, garamondBold, garamondBoldItalic],
  quattro: [quattroRegular, quattroItalic, quattroBold, quattroBoldItalic],
};

export async function newPdf(title: string, author: string, language: string) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(title);
  if (author) doc.setAuthor(author);
  doc.setLanguage(language);
  doc.setCreator("Nonpaper");
  doc.setProducer("Nonpaper (pdf-lib)");
  return doc;
}

export async function loadFonts(doc: PDFDocument, family: FontId): Promise<Fonts> {
  const [regular, italic, bold, boldItalic] = await Promise.all(
    fontFiles[family].map(async (url) => doc.embedFont(await (await fetch(url)).arrayBuffer(), { subset: true })),
  );
  return { regular, italic, bold, boldItalic };
}

export const fontOf = (f: Fonts, r: { italic?: boolean; bold?: boolean }) =>
  r.bold ? (r.italic ? f.boldItalic : f.bold) : r.italic ? f.italic : f.regular;

/** Glyphs the embedded latin subset lacks become their closest plain form. */
export const safe = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\u2028\u2029\t]/g, " ")
    // The fontsource "latin" subset: Basic Latin, Latin-1, OE ligatures, general punctuation, euro and trade mark.
    .replace(/[^\u0020-\u007E\u00A0-\u00FF\u0152\u0153\u2000-\u206F\u20AC\u2122]/g, (c) => {
      const base = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return base !== c && /^[\u0020-\u00FF]+$/.test(base) ? base : "?";
    });

export type Line = Run[];

/** A note's number: smaller, and raised above the line. */
const runSize = (r: Run, size: number) => (r.sup ? size * 0.62 : size);
const rise = (r: Run, size: number) => (r.sup ? size * 0.36 : 0);

/** Soft hyphen: where hyphenation may break a word. */
export const SHY = String.fromCharCode(173);
const unshy = (t: string) => t.split(SHY).join("");

/**
 * Greedy word wrap that keeps italics and bold. Measures every word with its own font.
 * With soft hyphens in the text (see `hyphenateRuns`), a word that does not fit is broken
 * at the last point that leaves the line full, and gets a hyphen.
 */
export function wrap(runs: Run[], width: number, fonts: Fonts, size: number, firstIndent = 0): Line[] {
  const words: Run[] = [];
  for (const r of runs)
    for (const part of safe(r.text).split(/(\s+)/))
      if (part) words.push({ ...r, text: /^\s+$/.test(part) ? " " : part });
  const w = (r: Run) => fontOf(fonts, r).widthOfTextAtSize(unshy(r.text), runSize(r, size));

  const lines: Line[] = [];
  let line: Run[] = [];
  let used = 0;
  let max = width - firstIndent;
  const push = () => {
    while (line.length && line[line.length - 1].text === " ") line.pop();
    lines.push(merge(line.map((r) => ({ ...r, text: unshy(r.text) }))));
    line = [];
    used = 0;
    max = width;
  };
  for (let word of words) {
    if (word.text === " " && !line.length) continue;
    let ww = w(word);
    while (used + ww > max && line.length) {
      if (word.text === " ") break;
      // Try to hyphenate: the longest piece that still fits, with its hyphen.
      const cuts = [...word.text.matchAll(new RegExp(SHY, "g"))].map((m) => m.index!).reverse();
      const cut = cuts.find((c) => used + w({ ...word, text: word.text.slice(0, c) + "-" }) <= max);
      if (cut === undefined) break;
      line.push({ ...word, text: word.text.slice(0, cut) + "-" });
      push();
      word = { ...word, text: word.text.slice(cut + 1) };
      ww = w(word);
    }
    if (used + ww > max && line.length) {
      push();
      if (word.text === " ") continue;
    }
    // A word longer than the whole line is cut where it must be.
    while (ww > max && word.text.length > 1) {
      const plainWord = unshy(word.text);
      let n = plainWord.length - 1;
      while (n > 1 && w({ ...word, text: plainWord.slice(0, n) }) > max - used) n--;
      line.push({ ...word, text: plainWord.slice(0, n) });
      push();
      word = { ...word, text: plainWord.slice(n) };
      ww = w(word);
    }
    line.push(word);
    used += ww;
  }
  if (line.length || !lines.length) push();
  return lines;
}

function merge(line: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of line) {
    const last = out[out.length - 1];
    if (last && !!last.italic === !!r.italic && !!last.bold === !!r.bold && last.rev === r.rev && !last.sup && !r.sup) last.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

export const lineWidth = (line: Line, fonts: Fonts, size: number) =>
  line.reduce((n, r) => n + fontOf(fonts, r).widthOfTextAtSize(r.text, runSize(r, size)), 0);

/** Draws a line; with `justify` the spaces stretch so the line fills `width`. */
export function drawLine(
  page: PDFPage,
  line: Line,
  x: number,
  y: number,
  fonts: Fonts,
  size: number,
  opts: { justify?: number; color?: ReturnType<typeof rgb> } = {},
) {
  const color = opts.color ?? ink;
  if (!opts.justify) {
    for (const r of line) {
      const font = fontOf(fonts, r);
      page.drawText(r.text, { x, y: y + rise(r, size), size: runSize(r, size), font, color });
      x += font.widthOfTextAtSize(r.text, runSize(r, size));
    }
    return;
  }
  const spaces = line.reduce((n, r) => n + (r.text.match(/ /g)?.length ?? 0), 0);
  const extra = spaces ? (opts.justify - lineWidth(line, fonts, size)) / spaces : 0;
  for (const r of line) {
    const font = fontOf(fonts, r);
    for (const part of r.text.split(/( )/)) {
      if (!part) continue;
      if (part === " ") {
        x += font.widthOfTextAtSize(" ", size) + extra;
        continue;
      }
      page.drawText(part, { x, y: y + rise(r, size), size: runSize(r, size), font, color });
      x += font.widthOfTextAtSize(part, runSize(r, size));
    }
  }
}

export const text = (s: string, style: Omit<Run, "text"> = {}): Run[] => [{ text: s, ...style }];
