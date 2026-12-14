import type { PDFDocumentProxy } from "pdfjs-dist";

/**
 * Rebuilds a manuscript from a PDF.
 * A PDF has no paragraphs, only text fragments positioned on the page:
 * here we put them back into lines, strip running heads and page numbers,
 * rejoin words hyphenated at line ends and recognize chapters and scene breaks.
 * Where we aren't sure we say so (doubts), without deciding for the author.
 */

interface Line {
  page: number;
  text: string;
  x: number;
  y: number;
  right: number;
  size: number;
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
  /** Almost no text: it's a scan and needs OCR. */
  scanned: boolean;
}

const countWords = (s: string) => (s.match(/[\p{L}\p{N}’']+/gu) ?? []).length;

function mode(values: number[]) {
  const freq = new Map<number, number>();
  for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

async function readLines(pdf: PDFDocumentProxy, onProgress?: (page: number) => void) {
  const pages: Line[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    onProgress?.(n);
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    const lines: Line[] = [];
    let cur: Line | null = null;
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      const [, , , d, x, y] = it.transform;
      const size = Math.abs(d) || it.height;
      if (!it.str) {
        if (it.hasEOL) cur = null;
        continue;
      }
      if (!cur || Math.abs(y - cur.y) > Math.max(cur.size, size) * 0.5) {
        cur = { page: n, text: "", x, y, right: x, size };
        lines.push(cur);
      } else if (x - cur.right > size * 0.2 && !cur.text.endsWith(" ") && !it.str.startsWith(" ")) {
        cur.text += " ";
      }
      cur.text += it.str;
      cur.right = Math.max(cur.right, x + it.width);
      cur.size = Math.max(cur.size, size);
      if (it.hasEOL) cur = null;
    }
    // Top to bottom (in PDF, y grows upward).
    lines.sort((a, b) => b.y - a.y || a.x - b.x);
    pages.push(lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() })).filter((l) => l.text));
  }
  return pages;
}

const PAGE_NUMBER = /^[-–—\s]*(?:pag(?:ina)?\.?|page|p\.)?\s*\d+(?:\s*(?:\/|di|of)\s*\d+)?[-–—\s]*$/i;
const HEADING_WORD = /^(capitolo|chapter|parte|part|libro|book|prologo|prologue|epilogo|epilogue|interludio)\b/i;
const ROMAN = /^[IVXLC]{1,7}\.?$/;
const SCENE_BREAK = /^[\s*⁂#~•·]+$|^(?:\*\s*){3}$/;

export async function importManuscript(
  pdf: PDFDocumentProxy,
  fallbackTitle: string,
  onProgress?: (page: number) => void,
): Promise<ManuscriptImport> {
  const pages = await readLines(pdf, onProgress);
  const removedLines: string[] = [];

  // Headers and footers: lines at the top or bottom that repeat across pages.
  const key = (s: string) => s.replace(/\d+/g, "#").toLowerCase();
  const edgeCount = new Map<string, number>();
  for (const lines of pages) {
    const edges = new Set([...lines.slice(0, 2), ...lines.slice(-2)].map((l) => key(l.text)));
    for (const k of edges) edgeCount.set(k, (edgeCount.get(k) ?? 0) + 1);
  }
  const repeatThreshold = Math.max(2, Math.ceil(pages.length * 0.4));
  const body: Line[] = [];
  for (const lines of pages) {
    lines.forEach((l, i) => {
      const atEdge = i < 2 || i >= lines.length - 2;
      if (atEdge && (PAGE_NUMBER.test(l.text) || (edgeCount.get(key(l.text)) ?? 0) >= repeatThreshold)) {
        removedLines.push(l.text);
      } else body.push(l);
    });
  }

  const totalChars = body.reduce((n, l) => n + l.text.length, 0);
  const scanned = totalChars < pages.length * 80;

  // Body text metrics: font size, left margin, line end, line spacing.
  const bodySize = mode(body.map((l) => Math.round(l.size * 2) / 2));
  const bodyLines = body.filter((l) => Math.abs(l.size - bodySize) < 0.6);
  const left = mode(bodyLines.map((l) => Math.round(l.x)));
  const rights = bodyLines.map((l) => l.right).sort((a, b) => a - b);
  const fullRight = rights[Math.floor(rights.length * 0.9)] ?? 0;
  const gaps: number[] = [];
  for (let i = 1; i < bodyLines.length; i++)
    if (bodyLines[i].page === bodyLines[i - 1].page) gaps.push(Math.round(bodyLines[i - 1].y - bodyLines[i].y));
  const leading = mode(gaps.filter((g) => g > 0)) || bodySize * 1.4;

  const chapters: ImportedChapter[] = [];
  const joinedWords: string[] = [];
  let chapter: ImportedChapter | null = null;
  let scene: ImportedScene | null = null;
  let para: string | null = null;
  let prev: Line | null = null;

  const flush = () => {
    if (para && scene) scene.paragraphs.push(para);
    para = null;
  };
  const newScene = () => {
    flush();
    if (!chapter) {
      chapter = { title: fallbackTitle, doubtful: false, scenes: [] };
      chapters.push(chapter);
    }
    if (scene && !scene.paragraphs.length) return; // no empty scenes
    scene = { title: "", paragraphs: [], words: 0 };
    chapter.scenes.push(scene);
  };

  for (const l of body) {
    const isWordHeading = HEADING_WORD.test(l.text) && l.text.length < 70;
    const isSizeHeading = l.size >= bodySize * 1.2 && l.text.length < 80;
    if (isWordHeading || isSizeHeading || ROMAN.test(l.text)) {
      flush();
      // A title on two lines (e.g. «Capitolo primo» / «La bora») stays a single title.
      const last = chapters.at(-1);
      if (last && prev && last.title && !last.scenes.some((s) => s.paragraphs.length) && prev.page === l.page && isSizeHeading) {
        last.title += ` · ${l.text}`;
      } else {
        chapter = { title: l.text, doubtful: !isWordHeading && !ROMAN.test(l.text), scenes: [] };
        chapters.push(chapter);
        scene = null;
      }
      prev = l;
      continue;
    }
    if (SCENE_BREAK.test(l.text)) {
      newScene();
      prev = l;
      continue;
    }
    if (!scene) newScene();

    const indented = l.x > left + bodySize * 0.8;
    const bigGap = prev && prev.page === l.page && prev.y - l.y > leading * 1.6;
    const prevShort = prev && prev.right < fullRight - bodySize * 2.5;
    if (para === null || indented || bigGap || prevShort) {
      flush();
      para = l.text;
    } else {
      // Word hyphenated at line end: «dell'al-» + «ba» → «dell'alba».
      const m = /([\p{L}’']+)[-­]$/u.exec(para);
      if (m && /^\p{Ll}/u.test(l.text)) {
        const rest = /^[\p{L}’']+/u.exec(l.text)?.[0] ?? "";
        joinedWords.push(m[1] + rest);
        para = para.slice(0, -1) + l.text;
      } else {
        para += ` ${l.text}`;
      }
    }
    prev = l;
  }
  flush();

  // Scene titles from the first words; drop empty chapters and scenes.
  const result = chapters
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

  return {
    pages: pages.length,
    chapters: result,
    words: result.reduce((n, c) => n + c.scenes.reduce((m, s) => m + s.words, 0), 0),
    removedLines,
    joinedWords,
    scanned,
  };
}
