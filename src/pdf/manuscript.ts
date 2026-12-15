import type { PDFDocumentProxy } from "pdfjs-dist";
import { escapeXmlText, HtmlRuns } from "../import/structure";

/**
 * Rebuilds a manuscript from a PDF.
 * A PDF has no paragraphs, only text fragments positioned on the page: here we put them back into lines,
 * columns and paragraphs, strip running heads and page numbers, rejoin words hyphenated at line ends,
 * bring footnotes back to their place and recognize chapters and scene breaks.
 * Where we aren't sure we say so (doubts), without deciding for the author.
 *
 * Margins are measured on each page and column, never on the whole book: a bound book has them mirrored
 * on left and right pages, and one measure for all would break every line of half the pages.
 */

/** A piece of text as it sits on the page, in points, y growing upward. */
export interface Fragment {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  italic?: boolean;
  bold?: boolean;
}

interface Run {
  text: string;
  italic: boolean;
  bold: boolean;
  /** A raised number or asterisk: the mark of a footnote. */
  mark?: boolean;
}

interface Line {
  page: number;
  /** The page or column it belongs to: margins are measured there. */
  frame: number;
  text: string;
  runs: Run[];
  x: number;
  y: number;
  right: number;
  size: number;
  /** A drop cap begins here: always a new paragraph. */
  opens?: boolean;
}

export interface ImportedScene {
  title: string;
  paragraphs: string[];
  /** The same paragraphs as HTML, with italics and notes, when the source has them (Word). */
  html?: string[];
  words: number;
}

export interface ImportedChapter {
  title: string;
  /** Title recognized only by font size: needs checking. */
  doubtful: boolean;
  scenes: ImportedScene[];
}

export interface ManuscriptImport {
  pages: number;
  chapters: ImportedChapter[];
  words: number;
  removedLines: string[];
  joinedWords: string[];
  /** No text to import, or only stray words over many pages: a scan, which needs OCR. */
  scanned: boolean;
}

const countWords = (s: string) => (s.match(/[\p{L}\p{N}’']+/gu) ?? []).length;

function mode(values: number[]) {
  const freq = new Map<number, number>();
  for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}
const half = (n: number) => Math.round(n * 2) / 2;

/** The fragments of each page. Text at an angle (watermarks, stamps) is left out. */
async function readPages(pdf: PDFDocumentProxy, onProgress?: (page: number) => void) {
  const pages: Fragment[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    onProgress?.(n);
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    // Italics are only in the name of the font, known once the page has been interpreted.
    const faces = new Map<string, { italic: boolean; bold: boolean }>();
    await page.getOperatorList().catch(() => null);
    const face = (id: string) => {
      let f = faces.get(id);
      if (!f) {
        const font = (page.commonObjs.has(id) ? page.commonObjs.get(id) : null) as { name?: string; italic?: boolean; bold?: boolean; black?: boolean } | null;
        const name = font?.name ?? "";
        f = { italic: !!font?.italic || /ital|obliq/i.test(name), bold: !!(font?.bold || font?.black) || /bold|black|heavy/i.test(name) };
        faces.set(id, f);
      }
      return f;
    };
    const out: Fragment[] = [];
    for (const it of tc.items) {
      if (!("str" in it) || !it.str) continue;
      const [a, b, c, d, x, y] = it.transform as number[];
      if (Math.abs(b) > Math.abs(a) * 0.05 || a < 0) continue;
      out.push({ text: it.str, x, y, width: it.width, size: Math.hypot(c, d) || it.height, ...face(it.fontName) });
    }
    pages.push(out);
    page.cleanup();
  }
  return pages;
}

const MARK = /^\s*(?:\d{1,3}|\*{1,3}|[†‡])\s*$/;

/** Fragments on the same baseline, left to right, cut where a wide empty space divides them. */
function segments(fragments: Fragment[], page: number): Line[] {
  const solid = fragments.filter((f) => f.text.trim());
  const body = mode(solid.flatMap((f) => Array<number>(Math.min(200, f.text.length)).fill(half(f.size)))) || 10;
  const rows: { y: number; size: number; items: Fragment[] }[] = [];
  // Full-size text first: raised numbers then join the line they belong to.
  const small = (f: Fragment) => f.size < body * 0.8 && MARK.test(f.text);
  for (const f of [...solid.filter((f) => !small(f)), ...solid.filter(small)]) {
    const raised = small(f);
    const row = rows.find((r) => (raised ? f.y - r.y > -1 && f.y - r.y < r.size * 0.65 && r.size > f.size : Math.abs(r.y - f.y) < Math.min(r.size, f.size) * 0.35 && Math.max(r.size, f.size) < Math.min(r.size, f.size) * 1.7));
    if (row) row.items.push(f);
    else rows.push({ y: f.y, size: f.size, items: [f] });
  }
  const out: Line[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    let line: Line | null = null;
    for (const f of row.items) {
      const gap: number = line ? f.x - line.right : 0;
      if (!line || gap > Math.max(row.size, f.size) * 1.8) {
        line = { page, frame: 0, text: "", runs: [], x: f.x, y: row.y, right: f.x, size: f.size };
        out.push(line);
      } else if (gap > f.size * 0.16 && !/\s$/.test(line.runs.at(-1)!.text) && !/^\s/.test(f.text)) line.runs.at(-1)!.text += " ";
      line.runs.push({ text: f.text, italic: !!f.italic, bold: !!f.bold, ...(small(f) && line.runs.length > 0 && f.y > row.y + 0.5 && { mark: true }) });
      // A fragment can end in spaces that stick out of the margin.
      const trail = f.text.length - f.text.trimEnd().length;
      line.right = Math.max(line.right, f.x + f.width * (1 - trail / f.text.length));
      line.size = Math.max(line.size, f.size);
    }
  }
  return out;
}

const tidy = (l: Line) => {
  l.text = l.runs.filter((r) => !r.mark).map((r) => r.text).join("").replace(/\s+/g, " ").trim();
  return l;
};

/** The empty strip between two columns, when the page has them. */
function gutter(lines: Line[]): number | null {
  if (lines.length < 16) return null;
  const from = Math.min(...lines.map((l) => l.x));
  const to = Math.max(...lines.map((l) => l.right));
  let best: number | null = null;
  let fewest = lines.length * 0.2;
  for (let at = from + (to - from) * 0.3; at < from + (to - from) * 0.7; at += 2) {
    const across = lines.filter((l) => l.x < at && l.right > at).length;
    const before = lines.filter((l) => l.right <= at && l.right - l.x > (at - from) * 0.5).length;
    const after = lines.filter((l) => l.x >= at && l.right - l.x > (to - at) * 0.5).length;
    if (across < fewest && Math.min(before, after) >= 6 && Math.min(before, after) > lines.length * 0.15) {
      fewest = across;
      best = at;
    }
  }
  return best;
}

/** Lines in reading order: down a column, then the next; what runs across both comes where it stands. */
function readingOrder(page: Line[], nextFrame: () => number, usual: number | null): Line[] {
  const down = (a: Line, b: Line) => b.y - a.y || a.x - b.x;
  const all = [...page].sort(down);
  // A last page with a few lines has the columns of the others.
  const fits = usual !== null && all.some((l) => l.x >= usual) && all.filter((l) => l.x < usual && l.right > usual).length <= all.length * 0.2;
  const cut = gutter(all) ?? (fits ? usual : null);
  if (cut === null) {
    // No columns: pieces on the same baseline are one line (a tab, a table, a justified line with wide gaps).
    const out: Line[] = [];
    const frame = nextFrame();
    for (const l of all) {
      const last = out.at(-1);
      l.frame = frame;
      if (last && Math.abs(last.y - l.y) < 0.5 && Math.max(last.size, l.size) < Math.min(last.size, l.size) * 1.7) {
        last.runs.push({ text: " ", italic: false, bold: false }, ...l.runs);
        last.right = Math.max(last.right, l.right);
        last.size = Math.max(last.size, l.size);
      } else out.push(l);
    }
    return out.map(tidy);
  }
  const out: Line[] = [];
  let left: Line[] = [];
  let right: Line[] = [];
  const frames = [nextFrame(), nextFrame(), nextFrame()];
  const settle = () => {
    out.push(...left, ...right);
    left = [];
    right = [];
  };
  for (const l of all) {
    if (l.x < cut && l.right > cut) {
      settle();
      l.frame = frames[2];
      out.push(l);
    } else if (l.x < cut) {
      l.frame = frames[0];
      left.push(l);
    } else {
      l.frame = frames[1];
      right.push(l);
    }
  }
  settle();
  return out.map(tidy);
}

/** A large first letter goes back to its word, and the lines beside it to the margin. */
function dropCaps(lines: Line[], body: number): Line[] {
  const out = [...lines];
  for (const cap of lines) {
    if (cap.size < body * 1.8 || !/^[«“"‘'’]?\p{Lu}['’]?$/u.test(cap.text)) continue;
    const beside = out.filter((l) => l !== cap && l.size < body * 1.2 && l.x >= cap.right - 2 && l.x < cap.right + body * 2 && l.y > cap.y - body * 0.5 && l.y < cap.y + cap.size);
    const first = beside.sort((a, b) => b.y - a.y)[0];
    if (!first) continue;
    first.runs.unshift({ ...cap.runs[0], text: cap.text, bold: false });
    tidy(first);
    first.opens = true;
    const margin = Math.min(...beside.map((l) => l.x));
    for (const l of beside) l.x += cap.x - margin;
    out.splice(out.indexOf(cap), 1);
  }
  return out;
}

const PAGE_NUMBER = /^[-–—\s]*(?:pag(?:ina)?\.?|page|p\.)?\s*\d+(?:\s*(?:\/|di|of)\s*\d+)?[-–—\s]*$/i;
const ROMAN_PAGE = /^[ivxl]{1,7}$/;
const HEADING_WORD = /^(capitolo|chapter|parte|part|libro|book|prologo|prologue|epilogo|epilogue|interludio)\b/i;
const ROMAN = /^[IVXLC]{1,7}\.?$/;
const SCENE_BREAK = /^[\s*⁂#~•·]+$|^(?:\*\s*){3}$/;
const CONTENTS_LINE = /(?:\.\s?){4,}\s*\d+$/;
const ENDS = /[.!?…:;»”"’')\]]$/;

const NOTES_TITLE = /^(?:note|notes|endnotes|note (?:al|di) capitolo)$/i;
const NOTE_ITEM = /^(\d{1,3})[.)]?\s+(.+)$/;
/** A mark whose note has not been found yet. */
const WAITING = "\u0001";

/** Notes gathered at the end of a chapter go back to their numbers; a number left alone stays as it was, raised. */
function endnotes(chapters: ImportedChapter[]): ImportedChapter[] {
  const out: ImportedChapter[] = [];
  for (const c of chapters) {
    const before = out.at(-1);
    const items = (ps: string[]) => ps.map((p) => NOTE_ITEM.exec(p));
    const all = c.scenes.flatMap((s) => s.paragraphs);
    const own = NOTES_TITLE.test(c.title) && before && all.length > 0 && items(all).every(Boolean);
    const found = new Map<string, string>();
    if (own) for (const m of items(all)) found.set(m![1], m![2]);
    else {
      out.push(c);
      const last = c.scenes.at(-1);
      const from = last ? last.paragraphs.map((p) => NOTES_TITLE.test(p)).lastIndexOf(true) : -1;
      const list = from < 0 ? [] : items(last!.paragraphs.slice(from + 1));
      if (last && list.length && list.every(Boolean)) {
        for (const m of list) found.set(m![1], m![2]);
        last.paragraphs.splice(from);
        last.html?.splice(from);
      }
    }
    for (const s of (own ? before : c).scenes)
      s.html = s.html?.map((h) =>
        h.replace(new RegExp(`(<sup data-note=")${WAITING}([^"]*)"></sup>`, "g"), (whole, open: string, n: string) => {
          const note = found.get(n);
          if (note) {
            found.delete(n);
            return `${open}${escapeXmlText(note)}"></sup>`;
          }
          return own || !NOTES_TITLE.test(chapters[chapters.indexOf(c) + 1]?.title ?? "") ? `<sup>${n}</sup>` : whole;
        }),
      );
    // A note whose number was not in the text is not lost.
    const rest = (own ? before : c).scenes.at(-1);
    for (const [n, note] of found) {
      rest?.paragraphs.push(`${n}. ${note}`);
      rest?.html?.push(escapeXmlText(`${n}. ${note}`));
    }
  }
  return out;
}

export async function importManuscript(
  pdf: PDFDocumentProxy,
  fallbackTitle: string,
  onProgress?: (page: number) => void,
): Promise<ManuscriptImport> {
  return rebuild(await readPages(pdf, onProgress), fallbackTitle);
}

/** From the fragments of each page to chapters, scenes and paragraphs. */
export function rebuild(fragments: Fragment[][], fallbackTitle: string): ManuscriptImport {
  let frames = 0;
  const raw = fragments.map((f, i) => segments(f, i + 1).map(tidy).filter((l) => l.text));
  // Weighed by letters: many short lines of another size must not win over the text.
  const sizes = new Map<number, number>();
  for (const l of raw.flat()) sizes.set(half(l.size), (sizes.get(half(l.size)) ?? 0) + l.text.length);
  const bodySize = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
  const isBody = (l: Line) => Math.abs(l.size - bodySize) < Math.max(0.6, bodySize * 0.07);

  const spacing = (lines: Line[]) => {
    const gaps: number[] = [];
    for (let i = 1; i < lines.length; i++) {
      const [a, b] = [lines[i - 1], lines[i]];
      if (a.frame === b.frame && a.page === b.page && isBody(a) && isBody(b) && a.y - b.y > bodySize * 0.8) gaps.push(half(a.y - b.y));
    }
    return mode(gaps);
  };

  const removedLines: string[] = [];
  const removed = new Set<Line>();
  const drop = (l: Line) => {
    removed.add(l);
    removedLines.push(l.text);
  };

  // Running heads and feet, before columns: they repeat, or always stand at the same height, apart from the text.
  const rows = raw.map((ls) => [...ls].sort((a, b) => b.y - a.y || a.x - b.x));
  const rough = spacing(rows.flat()) || bodySize * 1.4;
  const key = (s: string) => s.replace(/\d+/g, "#").replace(/\b[ivxl]+\b/g, "#").toLowerCase();
  const heights = (ls: Line[]) => [...new Set(ls.map((l) => Math.round(l.y)))];
  const edge = (ls: Line[], top: boolean) => {
    const ys = heights(ls);
    const pick = top ? ys.slice(0, 2) : ys.slice(-2);
    return ls.filter((l) => pick.includes(Math.round(l.y)));
  };
  const repeats = new Map<string, number>();
  const bands = [new Map<number, number>(), new Map<number, number>()];
  /** The outermost line, when it stands apart and does not read like the end of a sentence. */
  const apart = (ls: Line[], top: boolean): Line[] => {
    const ys = heights(ls);
    if (ys.length < 3) return [];
    const [y, next] = top ? [ys[0], ys[1]] : [ys.at(-1)!, ys.at(-2)!];
    const out = ls.filter((l) => Math.round(l.y) === y);
    return Math.abs(y - next) > rough * 1.4 && out.every((l) => l.text.length < 90 && !/[.!?»”]$/.test(l.text)) ? out : [];
  };
  for (const ls of rows) {
    for (const k of new Set([...edge(ls, true), ...edge(ls, false)].map((l) => key(l.text)))) repeats.set(k, (repeats.get(k) ?? 0) + 1);
    [true, false].forEach((top, i) => {
      const y = apart(ls, top)[0]?.y;
      if (y !== undefined) bands[i].set(Math.round(y / 3), (bands[i].get(Math.round(y / 3)) ?? 0) + 1);
    });
  }
  // Page numbers stand at the same height on most pages; a chapter's number, alone at the top, does not.
  const isFolio = (l: Line) => (PAGE_NUMBER.test(l.text) || ROMAN_PAGE.test(l.text)) && l.size < bodySize * 1.2;
  const folios = new Map<number, number>();
  const folioOn = rows.map((ls) => [...new Set([...edge(ls, true), ...edge(ls, false)])].filter(isFolio));
  const level = (l: Line) => [-1, 0, 1].reduce((n, d) => n + (folios.get(Math.round(l.y / 3) + d) ?? 0), 0);
  for (const f of folioOn) for (const y of new Set(f.map((l) => Math.round(l.y / 3)))) folios.set(y, (folios.get(y) ?? 0) + 1);
  folioOn.forEach((f) => {
    const most = Math.max(...f.map(level));
    for (const l of f) if (level(l) === most && (most > 1 || rows.length < 3 || f.length === 1)) drop(l);
  });
  const often = Math.max(2, Math.ceil(rows.length * 0.4));
  const steady = Math.max(3, Math.ceil(rows.length * 0.3));
  for (const ls of rows) {
    [true, false].forEach((top, i) => {
      // What is left of the edges: page numbers are gone already.
      const alone = apart(ls, top);
      for (const l of edge(ls, top)) {
        if (removed.has(l) || isFolio(l)) continue;
        const band = Math.round(l.y / 3);
        const inBand = alone.includes(l) && [-1, 0, 1].reduce((n, d) => n + (bands[i].get(band + d) ?? 0), 0) >= steady;
        if (inBand || (repeats.get(key(l.text)) ?? 0) >= often) drop(l);
      }
    });
  }

  const kept = raw.map((ls) => ls.filter((l) => !removed.has(l) && !(CONTENTS_LINE.test(l.text) && (drop(l), true))));
  const cuts = kept.map(gutter).filter((c): c is number => c !== null);
  const usual = cuts.length > kept.length * 0.4 ? mode(cuts.map(Math.round)) : null;
  const pages = kept.map((ls) => {
    return dropCaps(readingOrder(ls, () => ++frames, usual), bodySize).filter((l) => l.text || l.runs.some((r) => r.mark));
  });

  // Footnotes: smaller text at the foot of a page or column, beginning with its mark.
  const notes = new Map<string, string>();
  const NOTE = /^(\d{1,3}|\*{1,3}|[†‡])[.)]?\s*(?=\S)/;
  const body: Line[] = [];
  for (const lines of pages) {
    for (const frame of new Set(lines.map((l) => l.frame))) {
      const own = lines.filter((l) => l.frame === frame);
      let from = own.length;
      while (from > 0 && own[from - 1].size < bodySize * 0.93) from--;
      const foot = own.slice(from);
      const start = foot.findIndex((l) => NOTE.test(l.text) || l.runs[0]?.mark);
      const marks = new Set(own.flatMap((l) => l.runs.filter((r) => r.mark).map((r) => r.text.trim())));
      if (start < 0 || from === 0) continue;
      let id = "";
      for (const l of foot.slice(start)) {
        const m = NOTE.exec(l.text);
        if (m && marks.has(m[1])) {
          id = `${l.page}:${m[1]}`;
          notes.set(id, l.text.slice(m[0].length));
        } else if (id) {
          const before = notes.get(id)!;
          notes.set(id, /\p{L}[-­]$/u.test(before) && /^\p{Ll}/u.test(l.text) ? before.slice(0, -1) + l.text : `${before} ${l.text}`);
        } else continue; // no mark in the text: it stays where it is
        removed.add(l);
      }
    }
    body.push(...lines.filter((l) => !removed.has(l)));
  }

  // The margins of every page and column: the leftmost place where lines often begin, the rightmost where they end.
  const margins = new Map<number, { left: number; right: number }>();
  const group = (key: (l: Line) => number) => {
    const m = new Map<number, Line[]>();
    for (const l of body) if (isBody(l)) m.set(key(l), [...(m.get(key(l)) ?? []), l]);
    return m;
  };
  const measure = (ls: Line[]) => {
    const starts = ls.map((l) => l.x).sort((a, b) => a - b);
    const left = starts.find((x) => starts.filter((o) => o >= x - 1 && o <= x + 2).length >= Math.max(2, ls.length * 0.12)) ?? starts[0];
    const ends = ls.map((l) => l.right).sort((a, b) => a - b);
    return { left, right: ends[Math.min(ends.length - 1, Math.floor(ends.length * 0.95))] };
  };
  // Pages with few lines borrow the measure of those on the same side of the book.
  const sides = new Map([...group((l) => l.page % 2)].map(([k, ls]) => [k, measure(ls)]));
  const columned = new Set(pages.filter((ls) => new Set(ls.map((l) => l.frame)).size > 1).flatMap((ls) => ls.map((l) => l.frame)));
  for (const [frame, ls] of group((l) => l.frame)) {
    const own = measure(ls);
    const side = sides.get(ls[0].page % 2);
    margins.set(frame, columned.has(frame) || !side || (ls.length >= 8 && Math.abs(own.left - side.left) > 3) ? own : { left: side.left, right: Math.max(own.right, side.right) });
  }
  const at = (l: Line) => margins.get(l.frame) ?? sides.get(l.page % 2) ?? { left: l.x, right: l.right };

  const leading = spacing(body) || bodySize * 1.4;
  const indent = (l: Line) => l.x - at(l).left;
  const centred = (l: Line) => {
    const { left, right } = at(l);
    return indent(l) > bodySize * 2 && Math.abs(l.x - left - (right - l.right)) < bodySize * 1.5;
  };

  // How this book marks a paragraph: an indent, some space, or only the last line that stops short.
  const inside = body.filter((l) => isBody(l) && !centred(l));
  const indents = inside.filter((l) => indent(l) > bodySize * 0.6 && indent(l) < bodySize * 5).length;
  const byIndent = indents > inside.length * 0.04;

  // Compound words keep their hyphen when the book writes them so elsewhere.
  const hyphened = new Set(body.flatMap((l) => l.text.match(/[\p{L}]+-[\p{L}]+/gu) ?? []).map((w) => w.toLowerCase()));

  const chapters: ImportedChapter[] = [];
  const joinedWords: string[] = [];
  let chapter: ImportedChapter | null = null;
  let scene: (ImportedScene & { html: string[] }) | null = null;
  let para: { runs: Run[]; page: number } | null = null;
  let prev: Line | null = null;
  let number = 0;

  const flush = () => {
    if (para && scene) {
      const out = new HtmlRuns();
      const spoken = para.runs.filter((r) => !r.mark && r.text.trim());
      const allBold = spoken.every((r) => r.bold);
      let space = true;
      for (const r of para.runs) {
        if (r.mark) {
          const id = r.text.trim();
          // Without a note at the foot of the page, it may be at the end of the chapter: see endnotes().
          out.note(notes.get(id) ?? `${WAITING}${id.slice(id.indexOf(":") + 1)}`);
          continue;
        }
        let text = r.text.replace(/\s+/g, " ");
        if (space) text = text.trimStart();
        if (!text) continue;
        space = text.endsWith(" ");
        // The spaces around a word in italics stay outside it.
        const [, lead, word, trail] = /^(\s*)(.*?)(\s*)$/.exec(text)!;
        out.put(lead, false, false);
        out.put(word, r.italic, r.bold && !allBold);
        out.put(trail, false, false);
      }
      const p = out.done(null);
      if (p.text) {
        scene.paragraphs.push(p.text);
        scene.html.push(p.html);
      }
    }
    para = null;
  };
  const newScene = () => {
    flush();
    if (!chapter) {
      chapter = { title: fallbackTitle, doubtful: false, scenes: [] };
      chapters.push(chapter);
    }
    if (scene && !scene.paragraphs.length) return; // no empty scenes
    scene = { title: "", paragraphs: [], html: [], words: 0 };
    chapter.scenes.push(scene);
  };

  body.forEach((l, i) => {
    const next = body[i + 1];
    const same = prev && prev.page === l.page && prev.frame === l.frame;
    const above = same ? prev!.y - l.y : Infinity;
    const below = next && next.page === l.page && next.frame === l.frame ? l.y - next.y : Infinity;
    const isolated = above > leading * 1.4 && below > leading * 1.4;
    const isWordHeading = HEADING_WORD.test(l.text) && l.text.length < 70 && (l.size >= bodySize * 1.1 || (isolated && !/[.,;]$/.test(l.text)) || /^\S+\s+(?:\d+|[IVXLC]+|\p{L}+)[.:]?$/u.test(l.text));
    const isSizeHeading = l.size >= bodySize * 1.2 && l.text.length < 80;
    const isRoman = ROMAN.test(l.text) && (isolated || l.size >= bodySize * 1.1);
    // "7" alone in the middle: a chapter, if it is the next one.
    const isNumber = /^\d{1,3}\.?$/.test(l.text) && isolated && Number.parseInt(l.text) === number + 1;
    const isBoldLine = isolated && l.text.length < 60 && !/[.,;:!?»”]$/.test(l.text) && l.runs.every((r) => r.bold || !r.text.trim()) && isBody(l);
    if (isWordHeading || isSizeHeading || isRoman || isNumber || isBoldLine) {
      flush();
      if (isNumber) number++;
      // A title on two lines (e.g. «Capitolo primo» / «La bora») stays a single title.
      const last = chapters.at(-1);
      const titled = last && prev && last === chapter && !last.scenes.some((s) => s.paragraphs.length);
      if (titled && prev!.page === l.page && (isSizeHeading || isBoldLine)) {
        // The same size and close by: one title that wrapped. Otherwise a title under its number.
        last.title += above < l.size * 1.7 && Math.abs(prev!.size - l.size) < 0.5 && !HEADING_WORD.test(last.title) && !ROMAN.test(last.title) ? ` ${l.text}` : ` · ${l.text}`;
      } else {
        chapter = { title: l.text, doubtful: !isWordHeading && !isRoman && !isNumber, scenes: [] };
        chapters.push(chapter);
        scene = null;
      }
      prev = l;
      return;
    }
    if (SCENE_BREAK.test(l.text)) {
      newScene();
      prev = l;
      return;
    }
    if (!scene) newScene();

    let starts = para === null || !prev || !!l.opens;
    if (!starts && prev) {
      const { left, right } = at(prev);
      const width = prev.right - prev.x;
      // The first word here would have fitted up there: the line was ended on purpose.
      const word = (l.text.split(" ")[0].length + 1) * ((l.right - l.x) / Math.max(1, l.text.length));
      const slack = right - prev.right - word;
      const ended = ENDS.test(prev.text);
      const indented = indent(l) > bodySize * 0.6 && !(!ended && same && indent(prev) > bodySize * 0.6 && Math.abs(prev.x - l.x) < 1); // a quotation set in
      const centre = centred(prev) !== centred(l);
      starts =
        indented ||
        centre ||
        above < 0 ||
        (same && above > leading * 1.22) ||
        (slack > bodySize * (byIndent ? 2 : 0.6) && ended) ||
        (slack > (right - left) * 0.3 && width > 0 && !/[-­,]$/.test(prev.text));
      // Across a page or a column a sentence left open goes on.
      if (!same && !ended && /^\p{Ll}/u.test(l.text)) starts = false;
    }
    const runs = l.runs.map((r) => (r.mark ? { ...r, text: `${l.page}:${r.text.trim()}` } : { ...r }));
    if (starts || !para) {
      flush();
      para = { runs, page: l.page };
    } else {
      const open = para as { runs: Run[]; page: number };
      const tail = [...open.runs].reverse().find((r) => !r.mark && r.text.trim());
      const head = runs.find((r) => r.text.trim());
      // Word hyphenated at line end: «dell'al-» + «ba» → «dell'alba».
      const m = /([\p{L}’']+)([-­])\s*$/u.exec(prev!.text);
      if (tail && head && !head.mark && m && /^\p{Ll}/u.test(l.text)) {
        const rest = /^[\p{L}’']+/u.exec(l.text)?.[0] ?? "";
        const keep = m[2] === "-" && hyphened.has(`${/\p{L}+$/u.exec(m[1])?.[0]}-${rest}`.toLowerCase());
        tail.text = tail.text.trimEnd().slice(0, keep ? undefined : -1);
        head.text = head.text.trimStart();
        open.runs.splice(open.runs.indexOf(tail) + 1, Infinity, ...open.runs.slice(open.runs.indexOf(tail) + 1).filter((r) => r.mark));
        if (!keep) joinedWords.push(m[1] + rest);
      } else open.runs.push({ text: " ", italic: false, bold: false });
      open.runs.push(...runs);
    }
    prev = l;
  });
  flush();

  // Scene titles from the first words; drop empty chapters and scenes.
  const result = endnotes(chapters)
    .map((c) => ({
      ...c,
      scenes: c.scenes
        .filter((s) => s.paragraphs.length)
        .map((s) => {
          const first = s.paragraphs[0].split(/\s+/).slice(0, 5).join(" ").replace(/[,.;:!?»"]+$/, "");
          return { ...s, title: `${first}…`, words: s.paragraphs.reduce((n, p) => n + countWords(p), 0) };
        }),
    }))
    .filter((c) => c.scenes.length);

  const words = result.reduce((n, c) => n + c.scenes.reduce((m, s) => m + s.words, 0), 0);
  // A page or two may hold a single sentence; a longer file with a stamp or a title here and there is a scan.
  const letters = body.reduce((n, l) => n + l.text.length, 0);
  return {
    pages: fragments.length,
    chapters: result,
    words,
    removedLines,
    joinedWords,
    scanned: words === 0 || (fragments.length > 2 && letters < fragments.length * 20),
  };
}
