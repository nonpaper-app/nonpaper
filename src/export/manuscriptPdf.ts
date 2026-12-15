import { BULLET_GLYPH, counterText, isOrdered } from "../editor/lists";
import { rgb, type PDFImage, type PDFPage } from "pdf-lib";
import { drawLine, ink, lineWidth, loadFonts, newPdf, tallest, text, wrap, type Fonts, type Line } from "./pdf";
import { bundledFont, compile, contentsAt, contentsWord, dress, lookOf, openings, type ContentsEntry } from "./compile";
import { hyphenateRuns } from "./hyphenate";
import { keepsTextStyles, MM, monospace, type PrintLayout } from "./layout";
import { plain, titledMatter, withEndnotes, type Chapter, type ExportSource, type Paragraph, type Run } from "./source";
import { fit, pictureData } from "./images";
import { cartelle, countChars, roundedWords } from "./standards";

export interface ManuscriptLabels {
  by: string;
  aboutWords: (n: number) => string;
  charsAndCartelle: (chars: number, cartelle: number) => string;
  /** Heading of the printed table of contents; "Contents" in the book's language when missing. */
  contents?: string;
}

type Slot =
  | {
      kind: "text";
      line: Line;
      indent: number;
      justify: boolean;
      size?: number;
      center?: boolean;
      right?: boolean;
      /** Offset from the left of the text block, and the width the line lives in (quotations, lists). */
      x?: number;
      w?: number;
      /** A list item's bullet or number, hanging before the line. */
      marker?: Line | Shape;
    }
  | { kind: "blank" }
  /** A picture: drawn from this slot down, over the blank slots that follow. */
  | { kind: "picture"; src: string; width: number; height: number }
  /** A table row over `lines` slots: each cell's lines, drawn with borders. */
  | { kind: "row"; cells: Line[][]; lines: number; header: boolean }
  /** A line of the table of contents: the title's last line carries the dots and the page number. */
  | { kind: "entry"; line: Line; x: number; entry?: number };
interface Page {
  slots: Slot[];
  /** Chapter openings and blank pages carry no running head. */
  opening?: boolean;
  blank?: boolean;
  /** Dedication, copyright, contents...: no running head and no number. */
  bare?: boolean;
}

/**
 * The novel laid out as the writer chose (see layout.ts). The text block is a grid of lines at
 * the chosen leading: every line sits on it, on every page. Right-hand (recto) pages are odd.
 */
export async function manuscriptPdf(source: ExportSource, l: PrintLayout, labels: ManuscriptLabels, onContents?: (entries: ContentsEntry[]) => void): Promise<Uint8Array> {
  // Notes go to the end of each chapter, the bibliography to the end of the book.
  const ready = compile(source, keepsTextStyles(l), l.sceneTitles);
  const { styles } = ready;
  const src = withEndnotes(ready);
  const W = l.page.width * MM;
  const H = l.page.height * MM;
  const doc = await newPdf(src.title, src.author, src.language);
  const fonts = await loadFonts(doc, l.font);
  // The app's own typefaces where the writer chose them; a font of the computer falls back to the layout's.
  const named = new Set<string>();
  for (const ch of src.chapters)
    for (const sc of ch.scenes)
      for (const p of sc.paragraphs)
        for (const rs of p.table ? p.table.rows.flat() : [p.runs]) for (const r of dress(styles, rs, lookOf(styles, p))) if (r.font) named.add(r.font);
  fonts.others = {};
  for (const name of named) {
    const id = bundledFont(name);
    if (!id) continue;
    if (id === l.font) fonts.others[name] = { ...fonts, others: undefined };
    else {
      const twin = Object.keys(fonts.others).find((n) => bundledFont(n) === id);
      fonts.others[name] = twin ? fonts.others[twin] : await loadFonts(doc, id);
    }
  }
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

  // Pictures from the text, embedded once each. PNG and JPEG only: others print as their description.
  const images = new Map<string, PDFImage>();
  for (const ch of src.chapters)
    for (const sc of ch.scenes)
      for (const p of sc.paragraphs) {
        if (!p.picture || images.has(p.picture.src)) continue;
        const d = pictureData(p.picture.src);
        if (d?.type === "png") images.set(p.picture.src, await doc.embedPng(d.bytes));
        else if (d?.type === "jpg") images.set(p.picture.src, await doc.embedJpg(d.bytes));
      }
  const listStep = size * 1.8;
  const tableSize = size * 0.9;
  const cellPad = size * 0.4;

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
  const centred = (runs: Run[], sz = size, align = l.chapter.align) => {
    const slotsPerLine = Math.max(1, Math.ceil((sz * 1.15) / l.leading));
    for (const line of wrap(runs, width, fonts, sz)) {
      for (let k = 1; k < slotsPerLine; k++) put({ kind: "blank" });
      put({ kind: "text", line, indent: 0, justify: false, size: sz, center: align === "center" });
    }
  };
  /** A line of text with the slots its type and spacing need: the text stays on the grid. */
  const slotsFor = (line: Run[], leading?: number) =>
    leading ? Math.max(1, Math.round((leading * tallest(line, size)) / l.leading)) : Math.max(1, Math.ceil((tallest(line, size) * 1.15) / l.leading - 0.05));
  const space = (points: number | undefined) => {
    const n = Math.round((points ?? 0) / l.leading);
    for (let k = 0; k < n && page.slots.length; k++) put({ kind: "blank" });
  };
  // Before the body: the title page. In a bound book its back is blank, or holds the copyright page.
  const front = l.titlePage ? 1 : 0;
  if (l.titlePage && l.mirror && src.chapters[0]?.matter !== "copyright") pages.push({ slots: [], blank: true });
  const physical = () => front + pages.length + 1; // of the page being filled
  const newPage = (recto: boolean) => {
    if (page.slots.length) flush();
    if (recto && l.mirror && physical() % 2 === 0) pages.push({ slots: [], blank: true });
  };
  const rectoStart = l.chapter.start === "recto";

  /* The table of contents: its pages are laid out now, their numbers are known only at the end. */
  const entries: ContentsEntry[] = src.chapters.flatMap((c) => (c.title ? [{ title: c.title, depth: c.depth }] : []));
  const entryPages: number[] = [];
  const tocAt = l.toc && entries.length ? contentsAt(src.chapters) : -1;
  const numberW = fonts.regular.widthOfTextAtSize("0000", size);
  const contents = () => {
    newPage(rectoStart);
    const from = pages.length;
    for (let k = 0; k < Math.round(L * l.chapter.drop * 0.5); k++) put({ kind: "blank" });
    const word = labels.contents || contentsWord(src.language);
    centred(text(l.chapter.uppercase ? word.toUpperCase() : word, { bold: !mono && l.chapter.scale <= 1.15 }), size * l.chapter.scale);
    put({ kind: "blank" });
    entries.forEach((e, i) => {
      const x = Math.min(e.depth, 4) * size * 1.5;
      const lines = wrap(text(e.title, { bold: false }), width - x - numberW - size, fonts, size);
      if (room() < lines.length) flush();
      lines.forEach((line, k) => put({ kind: "entry", line, x, ...(k === lines.length - 1 && { entry: i }) }));
    });
    flush();
    for (const pg of pages.slice(from)) pg.bare = true;
  };
  /** A dedication, an epigraph or a copyright page: no title, its own place on the page. */
  const matterPage = (ch: Chapter) => {
    newPage(ch.matter !== "copyright" && rectoStart);
    const from = pages.length;
    const foot = ch.matter === "copyright";
    if (!foot) for (let k = 0; k < Math.round(L * 0.3); k++) put({ kind: "blank" });
    const lines: Slot[] = [];
    for (const p of ch.scenes.flatMap((s) => s.paragraphs)) {
      const look = lookOf(styles, p);
      const align = look.align ?? (foot ? "left" : "center");
      const img = p.picture && images.get(p.picture.src);
      if (img) {
        const box = fit(img, width, L * l.leading * 0.5, 150 / 72);
        lines.push({ kind: "picture", src: p.picture!.src, width: box.width, height: box.height });
        for (let k = Math.ceil(box.height / l.leading); k > 0; k--) lines.push({ kind: "blank" });
        continue;
      }
      if (p.table) for (const row of p.table.rows) for (const line of wrap(row.flatMap((c, i) => (i ? [{ text: "  " }, ...c] : c)), width, fonts, size)) lines.push({ kind: "text", line, indent: 0, justify: false });
      if (!plain(p)) continue;
      for (const line of wrap(runsOf(dress(styles, p.runs, look)), width, fonts, size)) {
        for (let k = slotsFor(line, look.leading); k > 1; k--) lines.push({ kind: "blank" });
        lines.push({ kind: "text", line, indent: 0, justify: false, center: align === "center", right: align === "right" });
      }
      for (let k = Math.round((look.spaceAfter ?? 0) / l.leading); k > 0; k--) lines.push({ kind: "blank" });
    }
    // The copyright page reads from the foot up, as in printed books.
    if (foot) for (let k = L - lines.length; k > 0; k--) put({ kind: "blank" });
    lines.forEach(put);
    if (page.slots.length) flush();
    for (const pg of pages.slice(from)) pg.bare = true;
  };
  /** The first page that counts in a manuscript: everything before it has no number. */
  let firstNumbered = -1;

  openings(src.chapters, l).forEach(({ chapter: ch, page: opens, part, own }, ci) => {
    if (ci === tocAt) contents();
    if (ch.matter && !titledMatter(ch.matter)) return matterPage(ch);
    if (opens) {
      newPage(rectoStart);
      if (firstNumbered < 0) firstNumbered = pages.length;
      if (ch.title) entryPages.push(pages.length);
      if (ch.title) {
        page.opening = true;
        // A part alone on its page sits a little above the middle.
        const drop = Math.round(L * (part && own && l.partPage ? Math.max(0.38, l.chapter.drop) : l.chapter.drop));
        for (let k = 0; k < drop; k++) put({ kind: "blank" });
        const t = l.chapter.uppercase ? ch.title.toUpperCase() : ch.title;
        centred(text(t, { bold: !mono && l.chapter.scale <= 1.15 }), size * l.chapter.scale);
        put({ kind: "blank" });
        if (!mono) put({ kind: "blank" });
      }
    } else if (ch.title) {
      // Chapters run on: the title follows after a blank line, and takes two lines of text with it.
      if (room() < 6) flush();
      blank();
      if (ch.separator) {
        centred(text(ch.separator), size, "center");
        blank();
      } else blank();
      entryPages.push(pages.length);
      centred(text(l.chapter.uppercase ? ch.title.toUpperCase() : ch.title), size * l.chapter.scale);
      put({ kind: "blank" });
    } else if (page.slots.length && (ch.separator ?? l.sceneBreak)) {
      blank();
      centred(text(ch.separator ?? l.sceneBreak), size, "center");
      blank();
    } else if (page.slots.length && ch.separator === "") blank();
    ch.scenes.forEach((scene, si) => {
      let afterBreak = true;
      const mark = scene.separator ?? l.sceneBreak;
      if (si > 0 && scene.page) newPage(false);
      const top = !page.slots.length;
      if (scene.titled) {
        const lines = wrap(text(scene.title, { bold: true }), width, fonts, size);
        if (si > 0) {
          blank();
          if (scene.separator && !top) {
            centred(text(scene.separator), size, "center");
          }
          blank();
        }
        if (room() < lines.length + 3) flush();
        for (const line of lines) put({ kind: "text", line, indent: 0, justify: false, center: l.chapter.align === "center" });
        put({ kind: "blank" });
        afterBreak = true;
      } else if (si > 0 && !(scene.page && top)) {
        blank();
        // The notes of a chapter come after its usual mark, whatever its scenes have.
        if (mark) {
          centred(text(mark), size, "center");
          blank();
        }
      }
      let prev: Paragraph | undefined;
      scene.paragraphs.forEach((p) => {
        const before = prev;
        prev = p;
        const look = lookOf(styles, p);
        const own = dress(styles, p.runs, look);
        const align = look.align;
        const listItem = p.style === "bullet" || p.style === "ordered";
        if (p.style === "break") {
          blank();
          put({ kind: "text", line: text(l.sceneBreak || "* * *"), indent: 0, justify: false, center: true });
          blank();
          afterBreak = true;
          return;
        }
        if (p.picture) {
          const img = images.get(p.picture.src);
          if (!img) {
            put({ kind: "text", line: text(`[${p.picture.alt}]`, { italic: true }), indent: 0, justify: false, center: true });
            return;
          }
          const box = fit(img, width, L * l.leading * 0.6, 150 / 72);
          const n = Math.ceil(box.height / l.leading);
          blank();
          if (room() < n) flush();
          put({ kind: "picture", src: p.picture.src, width: box.width, height: box.height });
          for (let k = 1; k < n; k++) put({ kind: "blank" });
          blank();
          afterBreak = true;
          return;
        }
        if (p.table) {
          const cols = Math.max(...p.table.rows.map((r) => r.length));
          const colW = width / cols;
          blank();
          p.table.rows.forEach((r, ri) => {
            const header = p.table!.header && ri === 0;
            const cells = Array.from({ length: cols }, (_, ci) =>
              wrap(runsOf(dress(styles, r[ci] ?? []).map(({ size: _s, ...x }) => (header ? { ...x, bold: true } : x))), colW - 2 * cellPad, fonts, tableSize),
            );
            const n = Math.max(1, ...cells.map((c) => c.length));
            if (room() < n) flush(); // a row never splits across pages
            put({ kind: "row", cells, lines: n, header });
            for (let k = 1; k < n; k++) put({ kind: "blank" });
          });
          blank();
          afterBreak = true;
          return;
        }
        if (!plain(p)) return;
        if (look.newPage) newPage(false);
        if (p.style === "h2" || p.style === "h3") {
          const runs = own.map((r) => ({ ...r, bold: look.bold ?? true, italic: (look.italic ?? p.style === "h3") || r.italic }));
          const lines = wrap(runsOf(runs), width, fonts, size);
          const tall = lines.reduce((n, line) => n + slotsFor(line, look.leading), 0);
          if (look.spaceBefore === undefined) blank();
          else space(look.spaceBefore);
          if (room() < tall + 2) flush(); // a heading keeps two lines of text with it
          for (const line of lines) {
            for (let k = slotsFor(line, look.leading); k > 1; k--) put({ kind: "blank" });
            put({ kind: "text", line, indent: 0, justify: false, center: align === "center", right: align === "right" });
          }
          space(look.spaceAfter);
          afterBreak = true;
          return;
        }
        if (p.style === "quote" || listItem) {
          const x = p.style === "quote" ? (look.inset !== undefined ? look.inset * size : indentPt || size * 1.6) : listStep * ((p.depth ?? 0) + 1);
          const w = width - x - (p.style === "quote" ? x : 0);
          const startsBlock = before?.style !== p.style;
          if (startsBlock && page.slots.length) blank();
          const mark = listItem && !p.cont ? listMark(p) : undefined;
          const marker = typeof mark === "string" ? text(mark) : mark;
          const lines = wrap(runsOf(own), w, fonts, size);
          lines.forEach((line, k) => {
            for (let b = slotsFor(line, look.leading); b > 1; b--) put({ kind: "blank" });
            put({
              kind: "text",
              line,
              indent: 0,
              x,
              w,
              justify: (align === "justify" || (l.align === "justify" && !align)) && k < lines.length - 1,
              center: align === "center",
              right: align === "right",
              ...(k === 0 && marker && { marker }),
            });
          });
          space(look.spaceAfter);
          afterBreak = true;
          return;
        }
        if (before && (before.style === "quote" || before.style === "bullet" || before.style === "ordered")) blank();
        if (l.indent === 0 && !afterBreak) blank(); // block paragraphs
        space(look.spaceBefore);
        const placed = align === "center" || align === "right";
        const CM = MM * 10;
        const ownIndent = look.firstLine !== undefined ? look.firstLine * CM : look.indent !== undefined ? look.indent * size : undefined;
        const indent = placed ? 0 : (ownIndent ?? (l.indent === 0 || (l.flushFirst && afterBreak) ? 0 : indentPt));
        const x = look.left !== undefined ? look.left * CM : (look.inset ?? 0) * size;
        // Never narrower than a few words, whatever the page the writer chose.
        const w = Math.max(width * 0.2, width - x - (look.right !== undefined ? look.right * CM : (look.inset ?? 0) * size));
        afterBreak = false;
        const lines = wrap(runsOf(own), w, fonts, size, indent, look.tabs, x);
        // No single line of a paragraph alone at the foot (orphan) or head (widow) of a page.
        let breakAt = -1;
        const simple = lines.every((line) => slotsFor(line, look.leading) === 1);
        if (l.widows && lines.length > 1 && simple) {
          if (room() === 1) flush();
          else if (lines.length - room() === 1 && lines.length >= 3) breakAt = room() - 1;
        }
        lines.forEach((line, k) => {
          if (k === breakAt) flush();
          const tall = slotsFor(line, look.leading);
          if (room() < tall) flush();
          for (let b = tall; b > 1; b--) put({ kind: "blank" });
          put({
            kind: "text",
            line,
            indent: k === 0 ? indent : 0,
            ...((x || w !== width) && { x, w }),
            justify: (align === "justify" || (l.align === "justify" && !align)) && k < lines.length - 1,
            center: align === "center",
            right: align === "right",
          });
        });
        space(look.spaceAfter);
      });
    });
  });
  if (l.end) {
    blank();
    centred(text(l.end), size, "center");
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
  }

  /* ---- 3. Body pages ---- */
  const surname = src.author.trim().split(/\s+/).pop() ?? "";
  const small = size * 0.85;
  const headY = H - top / 2 - small / 3;
  const footY = (grid ? top : l.margins.bottom * MM) / 2;
  // Books count pages from the title page; manuscripts from the first page of text.
  const numberOf = (n: number) => String(l.mirror ? front + n + 1 : n - Math.max(0, firstNumbered) + 1);
  onContents?.(entries.map((e, i) => ({ ...e, page: numberOf(entryPages[i]) })));
  pages.forEach((pg, n) => {
    const phys = front + n + 1;
    const p = doc.addPage([W, H]);
    if (pg.blank) return;
    const left = leftOf(phys);
    const recto = phys % 2 === 1;
    const num = numberOf(n);
    const at = (s: string, where: "left" | "center" | "right", y: number, f: Fonts = fonts, sz = small) => {
      const t = text(s);
      const w = lineWidth(t, f, sz);
      drawLine(p, t, where === "left" ? left : where === "right" ? left + width - w : left + (width - w) / 2, y, f, sz, { color: ink });
    };
    if (!pg.opening && !pg.bare) {
      if (l.runningHead === "manuscript") at(`${surname ? `${surname} / ` : ""}${src.title.toUpperCase()} / ${num}`, "right", headY, fonts, size);
      if (l.runningHead === "book") at(recto ? src.title : src.author || src.title, "center", headY);
    }
    if (l.pageNumbers === "top-right" && !pg.bare && !(pg.opening && l.mirror)) at(num, "right", headY);
    if (l.pageNumbers === "top-outside" && !pg.bare && !pg.opening) at(num, recto || !l.mirror ? "right" : "left", headY);
    if (l.pageNumbers === "bottom-center" && !pg.bare) at(num, "center", footY);
    if (l.pageNumbers === "bottom-outside" && !pg.bare) at(num, recto || !l.mirror ? "right" : "left", footY);

    pg.slots.forEach((s, k) => {
      if (s.kind === "blank") return;
      if (s.kind === "entry") {
        drawLine(p, s.line, left + s.x, baseline(k), fonts, size);
        if (s.entry === undefined) return;
        const no = text(numberOf(entryPages[s.entry]));
        const nx = left + width - lineWidth(no, fonts, size);
        drawLine(p, no, nx, baseline(k), fonts, size);
        // Dots on one grid down the page, whatever the title's length.
        const step = mono ? charW : size * 0.6;
        const dot = text(".");
        for (let x = left + width - Math.ceil((left + width - nx) / step + 1) * step; x > left + s.x + lineWidth(s.line, fonts, size) + size * 0.4; x -= step)
          drawLine(p, dot, x, baseline(k), fonts, size);
        return;
      }
      const slotTop = H - top - k * l.leading;
      if (s.kind === "picture") {
        const img = images.get(s.src);
        if (img) p.drawImage(img, { x: left + (width - s.width) / 2, y: slotTop - s.height, width: s.width, height: s.height });
        return;
      }
      if (s.kind === "row") {
        const cols = s.cells.length;
        const colW = width / cols;
        const bottom = slotTop - s.lines * l.leading;
        const grey = rgb(0.6, 0.6, 0.6);
        s.cells.forEach((lines, ci) => {
          const cx = left + ci * colW;
          p.drawRectangle({ x: cx, y: bottom, width: colW, height: s.lines * l.leading, borderColor: grey, borderWidth: 0.5 });
          lines.forEach((line, li) => drawLine(p, line, cx + cellPad, baseline(k + li) - (l.leading - tableSize) / 4, fonts, tableSize));
        });
        return;
      }
      const sz = s.size ?? size;
      const ox = s.x ?? 0;
      const avail = s.w ?? width;
      const lw = lineWidth(s.line, fonts, sz);
      const x = s.center ? left + ox + (avail - lw) / 2 : s.right ? left + ox + avail - lw : left + ox + s.indent;
      if (s.marker && "shape" in s.marker) drawShape(p, s.marker.shape, left + ox - size * 0.5, baseline(k), sz);
      else if (s.marker) drawLine(p, s.marker, left + ox - lineWidth(s.marker, fonts, sz) - size * 0.5, baseline(k), fonts, sz);
      drawLine(p, s.line, x, baseline(k), fonts, sz, { justify: s.justify ? avail - s.indent : undefined });
    });
  });
  return doc.save();
}

/** A list mark the book's fonts lack (they hold only Latin letters): drawn, not typed. */
type Shape = { shape: "circle" | "diamond" | "square" | "check" };

/** The mark before a list item: the chosen one, else bullets by depth and plain numbers. */
function listMark(p: Paragraph): string | Shape {
  const n = p.num ?? 1;
  const m = p.marker ?? (p.style === "ordered" ? "1." : (["disc", "dash", "circle"] as const)[Math.min(p.depth ?? 0, 2)]);
  if (isOrdered(m)) return counterText(m, n);
  return m === "disc" || m === "dash" ? BULLET_GLYPH[m] : { shape: m };
}

/** Draws a list mark ending at `right`, sitting on the line like a bullet. */
function drawShape(page: PDFPage, shape: Shape["shape"], right: number, base: number, size: number) {
  const r = size * 0.16;
  const cx = right - r - size * 0.05;
  const cy = base + size * 0.3;
  const color = ink;
  if (shape === "circle") page.drawCircle({ x: cx, y: cy, size: r, borderColor: color, borderWidth: size * 0.05 });
  else if (shape === "square") page.drawRectangle({ x: cx - r * 0.9, y: cy - r * 0.9, width: r * 1.8, height: r * 1.8, color });
  else if (shape === "diamond")
    page.drawSvgPath(`M 0 ${-r * 1.3} L ${r} 0 L 0 ${r * 1.3} L ${-r} 0 Z`, { x: cx, y: cy, borderColor: color, borderWidth: size * 0.05 });
  else page.drawSvgPath(`M ${-r * 1.2} 0 L ${-r * 0.3} ${r} L ${r * 1.3} ${-r * 1.3}`, { x: cx, y: cy, borderColor: color, borderWidth: size * 0.07 });
}
