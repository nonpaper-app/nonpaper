import type { PDFPage } from "pdf-lib";
import { drawLine, inch, loadFonts, newPdf, paperSize, text, wrap, type Line, type Paper } from "./pdf";
import { allScenes, plain, type ExportSource, type Paragraph } from "./source";

/**
 * Screenplay in the industry layout: Courier 12 pt (10 characters an inch, 6 lines an inch),
 * 1.5 in left margin, cues at 3.7 in, dialogue at 2.5 in. One page is about one minute.
 */

export interface ScreenplayPdfOptions {
  paper: Paper;
  titlePage: boolean;
  sceneNumbers: boolean;
  labels: { writtenBy: string; more: string; contd: string };
}

const SIZE = 12;
const LH = 12; // 6 lines an inch
const CH = 7.2; // Courier: 10 characters an inch

type Kind = "heading" | "action" | "character" | "parenthetical" | "dialogue" | "transition";
interface Block {
  kind: Kind;
  lines: Line[];
  x: number;
  blankBefore: number;
  right?: boolean;
  bold?: boolean;
  sceneNo?: number;
  /** Dialogue blocks of one speech share a group: cue, parentheticals and lines stay together. */
  speech?: number;
  cue?: string;
}

export async function screenplayPdf(src: ExportSource, o: ScreenplayPdfOptions): Promise<Uint8Array> {
  const [W, H] = paperSize[o.paper];
  const doc = await newPdf(src.title, src.author, src.language);
  const fonts = await loadFonts(doc, "courier");
  const left = 1.5 * inch;
  const right = W - 1 * inch;
  const actionChars = Math.floor((right - left) / CH);
  const top = H - 1 * inch;
  const linesPerPage = Math.floor((H - 2 * inch) / LH);

  const col = {
    heading: { x: left, chars: actionChars },
    action: { x: left, chars: actionChars },
    character: { x: 3.7 * inch, chars: 38 },
    dialogue: { x: 2.5 * inch, chars: 35 },
    parenthetical: { x: 3.1 * inch, chars: 25 },
    transition: { x: left, chars: actionChars },
  } satisfies Record<Kind, { x: number; chars: number }>;

  /* ---- 1. Build the blocks ---- */
  const blocks: Block[] = [];
  let speech = 0;
  let cue = "";
  allScenes(src).forEach((scene, i) => {
    const paras: Paragraph[] = scene.paragraphs.filter((p) => plain(p) || p.el === "heading");
    if (paras[0]?.el !== "heading") paras.unshift({ el: "heading", runs: text(scene.title) });
    for (const p of paras) {
      const kind: Kind = p.el ?? "action";
      let runs = p.runs.length ? p.runs : text("");
      if (kind === "heading" || kind === "character" || kind === "transition")
        runs = runs.map((r) => ({ ...r, text: r.text.toUpperCase() }));
      if (kind === "parenthetical") runs = text(`(${plain(p).replace(/^\(|\)$/g, "")})`, { italic: false });
      const lines = wrap(runs, col[kind].chars * CH + 0.01, fonts, SIZE);
      const b: Block = { kind, lines, x: col[kind].x, blankBefore: 1 };
      if (kind === "heading") {
        b.blankBefore = blocks.length ? 2 : 0;
        b.bold = true;
        b.sceneNo = i + 1;
        b.lines = lines.map((l) => l.map((r) => ({ ...r, bold: true })));
      }
      if (kind === "character") {
        speech++;
        cue = plain(p).toUpperCase();
      }
      if (kind === "character" || kind === "parenthetical" || kind === "dialogue") {
        b.speech = speech;
        b.cue = cue;
        if (kind !== "character") b.blankBefore = 0;
      }
      if (kind === "transition") b.right = true;
      blocks.push(b);
    }
  });

  /* ---- 2. Paginate ---- */
  const pages: { lines: { line: Line; x: number; right?: boolean; sceneNo?: number }[] }[] = [];
  let page = { lines: [] as (typeof pages)[number]["lines"] };
  let used = 0;
  const newPage = () => {
    pages.push(page);
    page = { lines: [] };
    used = 0;
  };
  const put = (line: Line, x: number, extra: Partial<(typeof page.lines)[number]> = {}) => {
    page.lines.push({ line, x, ...extra });
    used++;
  };
  const blank = (n: number) => {
    if (!used) return; // never start a page with blank lines
    for (let k = 0; k < n && used < linesPerPage; k++) put([], 0);
  };
  const room = () => linesPerPage - used;

  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    const before = used ? b.blankBefore : 0;
    let need = before + b.lines.length;
    // A heading never ends a page: it takes at least two lines of what follows with it.
    // A cue or a parenthetical takes everything up to the first two lines of dialogue.
    if (b.kind === "heading") {
      const next = blocks[bi + 1];
      if (next) need += next.blankBefore + Math.min(2, next.lines.length);
    } else if (b.kind === "character" || b.kind === "parenthetical") {
      for (let k = bi + 1; k < blocks.length && blocks[k].speech === b.speech; k++) {
        if (blocks[k].kind === "dialogue") {
          // two lines of dialogue, plus the (MORE) line if the speech goes on to the next page
          need += Math.min(2, blocks[k].lines.length) + (blocks[k].lines.length > 2 ? 1 : 0);
          break;
        }
        need += blocks[k].lines.length;
      }
    }
    if (need > room()) {
      const canSplit = (b.kind === "action" || b.kind === "dialogue") && b.lines.length >= 4 && room() - before >= 2 + (b.kind === "dialogue" ? 1 : 0);
      if (!canSplit) {
        // A speech that breaks gets (MORE) at the bottom and NAME (CONT'D) at the top of the next page.
        const midSpeech = b.speech !== undefined && b.kind !== "character" && blocks[bi - 1]?.speech === b.speech;
        if (midSpeech && room() >= 1) put(text(`(${o.labels.more})`), col.character.x);
        newPage();
        if (midSpeech) put(text(`${b.cue} (${o.labels.contd})`), col.character.x);
      } else {
        blank(before);
        const fit = room() - (b.kind === "dialogue" ? 1 : 0);
        const take = Math.min(fit, b.lines.length - 2);
        for (const l of b.lines.slice(0, take)) put(l, b.x);
        if (b.kind === "dialogue") put(text(`(${o.labels.more})`), col.character.x);
        newPage();
        if (b.kind === "dialogue") put(text(`${b.cue} (${o.labels.contd})`), col.character.x);
        for (const l of b.lines.slice(take)) put(l, b.x);
        continue;
      }
    }
    blank(before);
    b.lines.forEach((l, k) => put(l, b.x, { right: b.right, ...(k === 0 && b.sceneNo && { sceneNo: b.sceneNo }) }));
  }
  if (page.lines.length) newPage();

  /* ---- 3. Draw ---- */
  if (o.titlePage) {
    const p = doc.addPage([W, H]);
    const center = (s: string, y: number, bold = false) => {
      const line = wrap(text(s, { bold }), right - left, fonts, SIZE);
      line.forEach((l, k) => {
        const w = l.reduce((n, r) => n + r.text.length * CH, 0);
        drawLine(p, l, (W - w) / 2, y - k * LH, fonts, SIZE);
      });
    };
    center(src.title.toUpperCase(), H * 0.62, true);
    if (src.author) {
      center(o.labels.writtenBy, H * 0.62 - 4 * LH);
      center(src.author, H * 0.62 - 6 * LH);
    }
  }
  pages.forEach((pg, n) => {
    const p: PDFPage = doc.addPage([W, H]);
    // Page numbers from page 2, top right, followed by a full stop, as in the trade.
    if (n > 0) {
      const label = `${n + 1}.`;
      drawLine(p, text(label), right - label.length * CH, H - 0.5 * inch, fonts, SIZE);
    }
    pg.lines.forEach(({ line, x, right: alignRight, sceneNo }, k) => {
      const y = top - (k + 1) * LH + 3;
      const w = line.reduce((s, r) => s + r.text.length * CH, 0);
      drawLine(p, line, alignRight ? right - w : x, y, fonts, SIZE);
      if (sceneNo && o.sceneNumbers) {
        const s = String(sceneNo);
        drawLine(p, text(s, { bold: true }), left - 0.6 * inch, y, fonts, SIZE);
        drawLine(p, text(s, { bold: true }), right + 0.25 * inch, y, fonts, SIZE);
      }
    });
  });
  return doc.save();
}
