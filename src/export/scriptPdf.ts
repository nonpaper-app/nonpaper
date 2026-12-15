import { drawLine, lineWidth, loadFonts, newPdf, paperSize, text, wrap, type Fonts, type Line, type Paper } from "./pdf";
import { layoutScript, type Block, type ScriptLabels, type ScriptLayout } from "./scriptLayout";
import type { ExportSource } from "./source";

/** Plays, monologues, radio and comics as a PDF (see scriptLayout.ts). */

/** One line of a page: what is drawn on it, side by side. */
export type ScriptRow = { line: Line; x: number }[];

/** Wraps the blocks and fills pages of rows. */
export function paginateScript(l: ScriptLayout, paper: Paper, fonts: Fonts): ScriptRow[][] {
  const perPage = Math.floor((paperSize[paper][1] - l.margins.top - l.margins.bottom) / l.leading);
  const rowsOf = (b: Block): ScriptRow[] => {
    const cells = b.cells.map((c) => wrap(c.runs, c.w, fonts, l.size).map((line) => ({ line, x: b.align ? c.x + (c.w - lineWidth(line, fonts, l.size)) / (b.align === "center" ? 2 : 1) : c.x })));
    return Array.from({ length: Math.max(...cells.map((c) => c.length)) }, (_, k) => cells.flatMap((c) => (c[k] ? [c[k]] : [])));
  };
  const blocks = l.blocks.map((b) => ({ ...b, rows: rowsOf(b) }));
  const pages: ScriptRow[][] = [];
  let page: ScriptRow[] = [];
  const flush = () => {
    if (page.length) pages.push(page);
    page = [];
  };
  blocks.forEach((b, i) => {
    if (b.page) flush();
    const before = page.length ? b.before : 0;
    // A heading or a name takes the first two lines of what follows with it.
    let need = before + b.rows.length;
    for (let k = i; blocks[k]?.keepNext && blocks[k + 1] && !blocks[k + 1].page; k++)
      need += blocks[k + 1].before + (blocks[k + 1].keepNext ? blocks[k + 1].rows.length : Math.min(2, blocks[k + 1].rows.length));
    let rows = b.rows;
    if (page.length && page.length + need > perPage) {
      const room = perPage - page.length - before;
      // Two lines at least on each side of a break, or the whole block moves on.
      const take = Math.min(room, rows.length - 2);
      if (!b.keepNext && take >= 2) {
        for (let k = 0; k < before; k++) page.push([]);
        page.push(...rows.slice(0, take));
        rows = rows.slice(take);
        flush();
        if (b.contd) page.push(...rowsOf(b.contd));
      } else flush();
    } else for (let k = 0; k < before; k++) page.push([]);
    // Longer than a page: it goes on as far as it needs.
    for (const r of rows) {
      if (page.length >= perPage) flush();
      page.push(r);
    }
  });
  flush();
  return pages;
}

export async function scriptPdf(src: ExportSource, o: { paper: Paper; titlePage: boolean; labels: ScriptLabels }): Promise<Uint8Array> {
  const l = layoutScript(src, o.paper, o.labels);
  const [W, H] = paperSize[o.paper];
  const doc = await newPdf(src.title, src.author, src.language);
  const fonts = await loadFonts(doc, l.font);

  if (o.titlePage) {
    const p = doc.addPage([W, H]);
    let y = H * 0.64;
    const center = (s: string, size: number, bold = false) => {
      for (const line of wrap(text(s, { bold }), l.width, fonts, size)) {
        drawLine(p, line, (W - lineWidth(line, fonts, size)) / 2, y, fonts, size);
        y -= size * 1.4;
      }
    };
    center(l.title.toUpperCase(), l.size * 1.5, true);
    y -= l.leading;
    if (l.author) {
      center(o.labels.writtenBy, l.size);
      center(l.author, l.size);
    }
    if (l.note) {
      y -= l.leading * 2;
      center(l.note, l.size);
    }
    if (l.cast) {
      let cp = doc.addPage([W, H]);
      let cy = H - l.margins.top - l.size;
      drawLine(cp, text(l.cast.label.toUpperCase(), { bold: true }), l.margins.left, cy, fonts, l.size);
      cy -= l.leading * 2;
      for (const name of l.cast.names) {
        if (cy < l.margins.bottom) {
          cp = doc.addPage([W, H]);
          cy = H - l.margins.top - l.size;
        }
        drawLine(cp, text(name), l.margins.left, cy, fonts, l.size);
        cy -= l.leading * 1.3;
      }
    }
  }

  paginateScript(l, o.paper, fonts).forEach((rows, n) => {
    const p = doc.addPage([W, H]);
    if (n) {
      const label = text(String(n + 1));
      drawLine(p, label, W - l.margins.right - lineWidth(label, fonts, l.size), H - l.margins.top / 2, fonts, l.size);
    }
    rows.forEach((row, k) => {
      for (const part of row) drawLine(p, part.line, l.margins.left + part.x, H - l.margins.top - k * l.leading - l.size, fonts, l.size);
    });
  });
  if (!doc.getPageCount()) doc.addPage([W, H]);
  return doc.save();
}
