import type { PDFPage } from "pdf-lib";
import { drawLine, ink, lineWidth, loadFonts, newPdf, text, wrap, type Fonts, type Line } from "./pdf";
import { hyphenateRuns } from "./hyphenate";
import { MM, monospace, type PrintLayout } from "./layout";
import { plain, withEndnotes, type ExportSource, type Run } from "./source";
import { cartelle, countChars, roundedWords } from "./standards";

export interface ManuscriptLabels {
  by: string;
  aboutWords: (n: number) => string;
  charsAndCartelle: (chars: number, cartelle: number) => string;
}

type Slot =
  | { kind: "text"; line: Line; indent: number; justify: boolean; size?: number; center?: boolean; right?: boolean }
  | { kind: "blank" };
interface Page {
  slots: Slot[];
  /** Chapter openings and blank pages carry no running head. */
  opening?: boolean;
  blank?: boolean;
}

/**
 * The novel laid out as the writer chose (see layout.ts). The text block is a grid of lines at
 * the chosen leading: every line sits on it, on every page. Right-hand (recto) pages are odd.
 */
export async function manuscriptPdf(source: ExportSource, l: PrintLayout, labels: ManuscriptLabels): Promise<Uint8Array> {
  // Notes go to the end of each chapter, the bibliography to the end of the book.
  const src = withEndnotes(source);
  const W = l.page.width * MM;
  const H = l.page.height * MM;
  const doc = await newPdf(src.title, src.author, src.language);
  const fonts = await loadFonts(doc, l.font);
  const size = l.size;
  const mono = monospace(l.font);
  const charW = fonts.regular.widthOfTextAtSize("M", size);
  const grid = mono ? l.grid : null;

  // The text block: from the grid (cartella), or what the margins leave.
  const width = grid ? grid.chars * charW : W - (l.margins.inner + l.margins.outer) * MM;
  const L = grid ? grid.lines : Math.floor((H - (l.margins.top + l.margins.bottom) * MM) / l.leading);
  const top = grid ? (H - L * l.leading) / 2 : l.margins.top * MM;
  const leftOf = (physical: number) =>
    grid ? (W - width) / 2 : (l.mirror && physical % 2 === 0 ? l.margins.outer : l.margins.inner) * MM;
  const baseline = (k: number) => H - top - k * l.leading - size;
  const indentPt = l.indent * size;
  const runsOf = (runs: Run[]) => (l.hyphenate ? hyphenateRuns(runs, src.language) : runs);

  /* ---- 1. Flow the text into pages of slots ---- */
  const pages: Page[] = [];
  let page: Page = { slots: [] };
  const flush = () => {
    pages.push(page);
    page = { slots: [] };
  };
  const room = () => L - page.slots.length;
  const put = (s: Slot) => {
    if (!room()) flush();
    page.slots.push(s);
  };
  const blank = () => page.slots.length > 0 && put({ kind: "blank" });
  const centred = (runs: Run[], sz = size) => {
    const slotsPerLine = Math.max(1, Math.ceil((sz * 1.15) / l.leading));
    for (const line of wrap(runs, width, fonts, sz)) {
      for (let k = 1; k < slotsPerLine; k++) put({ kind: "blank" });
      put({ kind: "text", line, indent: 0, justify: false, size: sz, center: l.chapter.align === "center" });
    }
  };
  // Pages before the body: the title page, and in a bound book its blank back.
  const front = (l.titlePage ? 1 : 0) + (l.titlePage && l.mirror ? 1 : 0);
  const physical = () => front + pages.length + 1; // of the page being filled
  const newChapterPage = () => {
    if (page.slots.length) flush();
    if (l.chapter.start === "recto" && l.mirror && physical() % 2 === 0) pages.push({ slots: [], blank: true });
  };

  src.chapters.forEach((ch, ci) => {
    const opens = ch.title && l.chapter.start !== "continue";
    if (opens || ci === 0) {
      newChapterPage();
      if (ch.title) {
        page.opening = true;
        const drop = Math.round(L * l.chapter.drop);
        for (let k = 0; k < drop; k++) put({ kind: "blank" });
        const t = l.chapter.uppercase ? ch.title.toUpperCase() : ch.title;
        centred(text(t, { bold: !mono && l.chapter.scale <= 1.15 }), size * l.chapter.scale);
        put({ kind: "blank" });
        if (!mono) put({ kind: "blank" });
      }
    } else if (ch.title) {
      // Chapters run on: the title follows after a blank line.
      blank();
      blank();
      centred(text(l.chapter.uppercase ? ch.title.toUpperCase() : ch.title), size * l.chapter.scale);
      put({ kind: "blank" });
    } else if (page.slots.length && l.sceneBreak) {
      blank();
      centred(text(l.sceneBreak));
      blank();
    }
    ch.scenes.forEach((scene, si) => {
      let afterBreak = si === 0;
      if (si > 0) {
        blank();
        if (l.sceneBreak) {
          centred(text(l.sceneBreak));
          blank();
        }
      }
      scene.paragraphs.forEach((p) => {
        if (!plain(p)) return;
        if (l.indent === 0 && !afterBreak) blank(); // block paragraphs
        const indent = l.indent === 0 || (l.flushFirst && afterBreak) ? 0 : indentPt;
        afterBreak = false;
        const lines = wrap(runsOf(p.runs), width, fonts, size, indent);
        // No single line of a paragraph alone at the foot (orphan) or head (widow) of a page.
        let breakAt = -1;
        if (l.widows && lines.length > 1) {
          if (room() === 1) flush();
          else if (lines.length - room() === 1 && lines.length >= 3) breakAt = room() - 1;
        }
        lines.forEach((line, k) => {
          if (k === breakAt) flush();
          put({ kind: "text", line, indent: k === 0 ? indent : 0, justify: l.align === "justify" && k < lines.length - 1 });
        });
      });
    });
  });
  if (l.end) {
    blank();
    centred(text(l.end));
  }
  if (page.slots.length) flush();

  /* ---- 2. Title page ---- */
  const center = (p: PDFPage, s: string, y: number, sz = size, bold = false) =>
    wrap(text(s, { bold }), width, fonts, sz).forEach((line, k) =>
      drawLine(p, line, (W - lineWidth(line, fonts, sz)) / 2, y - k * sz * 1.35, fonts, sz),
    );
  if (l.titlePage) {
    const tp = doc.addPage([W, H]);
    const left = leftOf(1);
    if (l.runningHead === "manuscript") {
      // Standard Manuscript Format: name top left, word count top right, title halfway down.
      if (src.author) drawLine(tp, text(src.author), left, baseline(0), fonts, size);
      const wc = text(labels.aboutWords(roundedWords(src.words)));
      drawLine(tp, wc, left + width - lineWidth(wc, fonts, size), baseline(0), fonts, size);
      center(tp, src.title.toUpperCase(), H / 2);
      if (src.author) center(tp, `${labels.by} ${src.author}`, H / 2 - 2 * l.leading);
    } else if (mono) {
      center(tp, src.title.toUpperCase(), H * 0.6, size, true);
      if (src.author) center(tp, src.author, H * 0.6 - 2 * l.leading);
      if (grid) {
        const chars = countChars(src.chapters.flatMap((c) => c.scenes.flatMap((s) => s.paragraphs.map(plain))));
        center(tp, labels.charsAndCartelle(chars, Math.ceil(cartelle(chars))), top + 2 * l.leading);
      }
    } else {
      if (src.author) center(tp, src.author.toUpperCase(), H * 0.74, size * 0.95);
      center(tp, src.title, H * 0.6, size * 2.2);
    }
    if (l.mirror) doc.addPage([W, H]); // the back of the title page stays blank
  }

  /* ---- 3. Body pages ---- */
  const surname = src.author.trim().split(/\s+/).pop() ?? "";
  const small = size * 0.85;
  const headY = H - top / 2 - small / 3;
  const footY = (grid ? top : l.margins.bottom * MM) / 2;
  pages.forEach((pg, n) => {
    const phys = front + n + 1;
    const p = doc.addPage([W, H]);
    if (pg.blank) return;
    const left = leftOf(phys);
    const recto = phys % 2 === 1;
    // Books count pages from the title page; manuscripts from the first page of text.
    const num = String(l.mirror ? phys : n + 1);
    const at = (s: string, where: "left" | "center" | "right", y: number, f: Fonts = fonts, sz = small) => {
      const t = text(s);
      const w = lineWidth(t, f, sz);
      drawLine(p, t, where === "left" ? left : where === "right" ? left + width - w : left + (width - w) / 2, y, f, sz, { color: ink });
    };
    if (!pg.opening) {
      if (l.runningHead === "manuscript") at(`${surname ? `${surname} / ` : ""}${src.title.toUpperCase()} / ${num}`, "right", headY, fonts, size);
      if (l.runningHead === "book") at(recto ? src.title : src.author || src.title, "center", headY);
    }
    if (l.pageNumbers === "top-right" && !(pg.opening && l.mirror)) at(num, "right", headY);
    if (l.pageNumbers === "top-outside" && !pg.opening) at(num, recto || !l.mirror ? "right" : "left", headY);
    if (l.pageNumbers === "bottom-center") at(num, "center", footY);
    if (l.pageNumbers === "bottom-outside") at(num, recto || !l.mirror ? "right" : "left", footY);

    pg.slots.forEach((s, k) => {
      if (s.kind === "blank") return;
      const sz = s.size ?? size;
      const x = s.center ? left + (width - lineWidth(s.line, fonts, sz)) / 2 : left + s.indent;
      drawLine(p, s.line, x, baseline(k), fonts, sz, { justify: s.justify ? width - s.indent : undefined });
    });
  });
  return doc.save();
}
