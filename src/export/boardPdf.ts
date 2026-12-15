import { rgb } from "pdf-lib";
import { drawLine, grey, ink, lineWidth, loadFonts, newPdf, paperSize, text, wrap, type Fonts, type Line, type Paper } from "./pdf";

/** The board on paper: index cards to cut out, and the outline as a table. */

export interface PrintedCard {
  /** Its place among the cards. */
  number: string;
  title: string;
  synopsis: string;
  /** Status, label, words: one line at the foot. */
  foot: string;
  /** The label's colour, "#rrggbb". */
  color?: string;
}

const hex = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** The first lines of a text; what does not fit ends with an ellipsis. */
function fitLines(s: string, width: number, max: number, fonts: Fonts, size: number, bold = false): Line[] {
  const lines = s.split(/\n+/).flatMap((p) => wrap(text(p, { bold }), width, fonts, size));
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = kept[max - 1].map((r) => r.text).join("");
  while (last && lineWidth(text(`${last}…`, { bold }), fonts, size) > width) last = last.slice(0, -1).trimEnd();
  kept[max - 1] = text(`${last}…`, { bold });
  return kept;
}

/** Eight cards a page, with light lines to cut along. */
export async function cardsPdf(title: string, language: string, cards: PrintedCard[], paper: Paper): Promise<Uint8Array> {
  const [W, H] = paperSize[paper];
  const doc = await newPdf(title, "", language);
  const fonts = await loadFonts(doc, "quattro");
  const margin = 28;
  const cols = 2;
  const rows = 4;
  const w = (W - 2 * margin) / cols;
  const h = (H - 2 * margin) / rows;
  const pad = 12;
  const inner = w - 2 * pad;
  for (let i = 0; i < Math.max(1, cards.length); i += cols * rows) {
    const page = doc.addPage([W, H]);
    cards.slice(i, i + cols * rows).forEach((c, k) => {
      const x = margin + (k % cols) * w;
      const top = H - margin - Math.floor(k / cols) * h;
      page.drawRectangle({ x, y: top - h, width: w, height: h, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.5, borderDashArray: [3, 3] });
      if (c.color) page.drawRectangle({ x: x + w - pad - 8, y: top - pad - 9, width: 8, height: 8, color: hex(c.color) });
      const no = text(`${c.number}  `);
      const noW = lineWidth(no, fonts, 10.5);
      drawLine(page, no, x + pad, top - pad - 8, fonts, 10.5, { color: grey });
      const titleLines = fitLines(c.title, inner - noW - (c.color ? 14 : 0), 2, fonts, 10.5, true);
      titleLines.forEach((l, li) => drawLine(page, l, x + pad + noW, top - pad - 8 - li * 13, fonts, 10.5));
      let y = top - pad - 14 - (titleLines.length - 1) * 13;
      page.drawLine({ start: { x: x + pad, y }, end: { x: x + w - pad, y }, thickness: 0.7, color: rgb(0.82, 0.3, 0.28) });
      y -= 14;
      const foot = top - h + pad;
      const room = Math.floor((y - foot - 8) / 12);
      fitLines(c.synopsis, inner, Math.max(1, room), fonts, 9).forEach((l, li) => drawLine(page, l, x + pad, y - li * 12, fonts, 9));
      if (c.foot) drawLine(page, fitLines(c.foot, inner, 1, fonts, 7.5)[0], x + pad, foot, fonts, 7.5, { color: grey });
    });
  }
  return doc.save();
}

export interface PrintedColumn {
  name: string;
  /** Its share of the width. */
  share: number;
  right?: boolean;
}
export interface PrintedRow {
  depth: number;
  folder: boolean;
  cells: string[];
}

/** The outline as a table across the page (landscape), its head repeated; the first column is the title, indented by depth. */
export async function outlinePdf(title: string, language: string, columns: PrintedColumn[], rows: PrintedRow[], paper: Paper): Promise<Uint8Array> {
  const [H, W] = paperSize[paper];
  const doc = await newPdf(title, "", language);
  const fonts = await loadFonts(doc, "quattro");
  const margin = 36;
  const size = 8.5;
  const leading = 11.5;
  const gap = 10;
  const total = columns.reduce((n, c) => n + c.share, 0);
  const free = W - 2 * margin - gap * (columns.length - 1);
  const widths = columns.map((c) => (free * c.share) / total);
  const lefts = widths.map((_, i) => margin + widths.slice(0, i).reduce((n, w) => n + w + gap, 0));
  const bottom = margin + 14;
  let page = doc.addPage([W, H]);
  let y = 0;
  const rule = (at: number, dark = false) => page.drawLine({ start: { x: margin, y: at }, end: { x: W - margin, y: at }, thickness: dark ? 0.7 : 0.35, color: dark ? ink : rgb(0.8, 0.8, 0.8) });
  const head = (first: boolean) => {
    y = H - margin;
    if (first) {
      drawLine(page, fitLines(title, W - 2 * margin, 1, fonts, 14, true)[0], margin, y - 10, fonts, 14);
      y -= 30;
    }
    columns.forEach((c, i) => {
      const l = fitLines(c.name, widths[i], 1, fonts, size, true)[0];
      drawLine(page, l, c.right ? lefts[i] + widths[i] - lineWidth(l, fonts, size) : lefts[i], y - size, fonts, size);
    });
    y -= leading + 4;
    rule(y, true);
  };
  head(true);
  for (const r of rows) {
    const inset = Math.min(r.depth, 6) * 10;
    // A row stays whole on its page: a very long synopsis is cut to a page's height.
    const most = Math.floor((H - 2 * margin - 60) / leading);
    const cells = r.cells.map((s, i) => fitLines(s, widths[i] - (i ? 0 : inset), most, fonts, size, !i && r.folder));
    const height = Math.max(...cells.map((c) => c.length)) * leading + 6;
    if (y - height < bottom) {
      page = doc.addPage([W, H]);
      head(false);
    }
    cells.forEach((lines, i) =>
      lines.forEach((l, k) => {
        const x = columns[i].right ? lefts[i] + widths[i] - lineWidth(l, fonts, size) : lefts[i] + (i ? 0 : inset);
        drawLine(page, l, x, y - 3 - size - k * leading, fonts, size);
      }),
    );
    y -= height;
    rule(y);
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const n = text(`${i + 1} / ${pages.length}`);
    drawLine(p, n, W - margin - lineWidth(n, fonts, 7.5), margin - 8, fonts, 7.5, { color: grey });
  });
  return doc.save();
}
