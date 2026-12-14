import type {
  ImportedChapter,
  ImportedScene,
  ManuscriptImport,
} from "../pdf/manuscript";

/**
 * From a word processor's paragraphs to chapters and scenes, the same way for Word and OpenDocument.
 * Chapters come from the top heading level (or from lines such as «Capitolo 3» when the author used
 * no heading styles), scenes from the next heading level or from breaks like «* * *».
 */

export interface Para {
  text: string;
  /** The paragraph as HTML: <em>, <strong>, <br> and footnotes as <sup data-note>. */
  html: string;
  /** 0 = the document's title, 1 = first heading level, …; null for body text. */
  level: number | null;
  notes: number;
}

export interface DocumentImport extends ManuscriptImport {
  format: "docx" | "odt";
  /** The document's own title (its Title style), when it has one. */
  title?: string;
  /** Chapters came from heading styles rather than from the words of the lines. */
  styled: boolean;
  footnotes: number;
}

const HEADING_WORD =
  /^(capitolo|chapter|parte|part|libro|book|prologo|prologue|epilogo|epilogue|interludio)\b/i;
const ROMAN = /^[IVXLC]{1,7}\.?$/;
const SCENE_BREAK = /^[\s*⁂#~•·]+$|^(?:\*\s*){3}$/;
const countWords = (s: string) => (s.match(/[\p{L}\p{N}’']+/gu) ?? []).length;

export const escapeXmlText = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Builds HTML runs, opening and closing <strong>/<em> only where the formatting changes. */
export class HtmlRuns {
  html = "";
  text = "";
  notes = 0;
  private i = false;
  private b = false;
  close() {
    if (this.i) this.html += "</em>";
    if (this.b) this.html += "</strong>";
    this.i = this.b = false;
  }
  put(s: string, italic: boolean, bold: boolean) {
    if (!s) return;
    if (this.i !== italic || this.b !== bold) {
      this.close();
      if (bold) this.html += "<strong>";
      if (italic) this.html += "<em>";
      this.i = italic;
      this.b = bold;
    }
    this.html += escapeXmlText(s);
    this.text += s;
  }
  lineBreak() {
    this.close();
    this.html += "<br>";
    this.text += " ";
  }
  note(text: string) {
    this.close();
    this.html += `<sup data-note="${escapeXmlText(text)}"></sup>`;
    this.notes++;
  }
  done(level: number | null): Para {
    this.close();
    return {
      text: this.text.replace(/\s+/g, " ").trim(),
      html: this.html.trim(),
      level,
      notes: this.notes,
    };
  }
}

export function buildManuscript(
  paras: Para[],
  fallbackTitle: string,
  format: DocumentImport["format"],
): DocumentImport {
  paras = paras.filter((p) => p.text || p.notes);
  let title: string | undefined;
  const levels = [
    ...new Set(
      paras.map((p) => p.level).filter((l): l is number => l !== null && l > 0),
    ),
  ].sort((a, b) => a - b);
  const chapterLevel = levels[0] ?? null;
  const sceneLevel = levels[1] ?? null;

  const chapters: ImportedChapter[] = [];
  let chapter: ImportedChapter | null = null;
  let scene: (ImportedScene & { html: string[] }) | null = null;
  let footnotes = 0;
  const newChapter = (t: string) => {
    chapter = { title: t, doubtful: false, scenes: [] };
    chapters.push(chapter);
    scene = null;
  };
  const newScene = (t = "") => {
    if (!chapter) newChapter(title ?? fallbackTitle);
    if (scene && !scene.paragraphs.length) {
      if (t) scene.title = t;
      return;
    }
    scene = { title: t, paragraphs: [], html: [], words: 0 };
    chapter!.scenes.push(scene);
  };

  for (const p of paras) {
    if (p.level === 0) {
      if (!title && !chapters.length) title = p.text;
      else newChapter(p.text);
      continue;
    }
    if (p.level !== null && p.level === chapterLevel) {
      newChapter(p.text);
      continue;
    }
    if (p.level !== null && p.level === sceneLevel) {
      newScene(p.text);
      continue;
    }
    const short = p.text.length < 70;
    if (
      chapterLevel === null &&
      short &&
      (HEADING_WORD.test(p.text) || ROMAN.test(p.text))
    ) {
      newChapter(p.text);
      continue;
    }
    if (SCENE_BREAK.test(p.text) && !p.notes) {
      newScene();
      continue;
    }
    if (!scene) newScene();
    scene!.paragraphs.push(p.text);
    scene!.html.push(p.html);
    footnotes += p.notes;
  }

  const result = chapters
    .map((c) => ({
      ...c,
      scenes: c.scenes
        .filter((s) => s.paragraphs.length)
        .map((s) => {
          const first = s.paragraphs[0]
            .split(/\s+/)
            .slice(0, 5)
            .join(" ")
            .replace(/[,.;:!?»"]+$/, "");
          return {
            ...s,
            title: s.title || `${first}…`,
            words: s.paragraphs.reduce((n, p) => n + countWords(p), 0),
          };
        }),
    }))
    .filter((c) => c.scenes.length);

  return {
    pages: 0,
    chapters: result,
    words: result.reduce(
      (n, c) => n + c.scenes.reduce((m, s) => m + s.words, 0),
      0,
    ),
    removedLines: [],
    joinedWords: [],
    scanned: false,
    title,
    format,
    styled: chapterLevel !== null,
    footnotes,
  };
}
