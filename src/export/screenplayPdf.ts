import type { PDFPage } from "pdf-lib";
import { drawLine, inch, loadFonts, newPdf, paperSize, text, wrap, type Fonts, type Line, type Paper } from "./pdf";
import { allScenes, plain, type ExportSource, type Paragraph, type Run } from "./source";
import { revisionColours, type RevisionColour } from "../screenplay/elements";
import { anchorPages, letters, sceneNumbers, type Production, type ScriptLock } from "../screenplay/production";

/**
 * Screenplay in the industry layout: Courier 12 pt (10 characters an inch, 6 lines an inch),
 * 1.5 in left margin, cues at 3.7 in, dialogue at 2.5 in. One page is about one minute.
 * Production drafts (src/screenplay/production.ts): locked scene numbers and pages, «*» beside revised
 * lines and the revision named at the top of the pages it changed. Dual dialogue in two columns.
 */

export interface ScreenplayPdfOptions {
  paper: Paper;
  titlePage: boolean;
  sceneNumbers: boolean;
  labels: {
    writtenBy: string;
    more: string;
    contd: string;
    /** "OMITTED", for scenes and pages cut after the lock. */
    omitted?: string;
    /** "Blue revision 12/12/26". */
    revision?: (colour: RevisionColour, date: string) => string;
  };
  production?: Production;
  /** Only the pages with revised lines, as productions send them out. */
  onlyRevised?: boolean;
}

const SIZE = 12;
const LH = 12; // 6 lines an inch
const CH = 7.2; // Courier: 10 characters an inch

type Element = "heading" | "action" | "character" | "parenthetical" | "dialogue" | "transition";
type Speaking = "character" | "parenthetical" | "dialogue";
interface Part {
  line: Line;
  x: number;
  right?: boolean;
}
type Row = Part[];
interface Block {
  kind: Element | "dual";
  rows: Row[];
  blankBefore: number;
  sceneNo?: string;
  /** Dialogue blocks of one speech share a group: cue, parentheticals and lines stay together. */
  speech?: number;
  cue?: string;
  /** A cue speaking at the same time as the speech before. */
  dual?: boolean;
  /** Id of the paragraph the block comes from, for locked pages. */
  pid?: string;
  runs?: Run[];
}
export interface ScriptPage {
  rows: { parts: Row; sceneNo?: string }[];
  label: string;
  /** Ids of the paragraphs that start on the page. */
  starts: string[];
  omitted?: boolean;
}

/** Lays the script out in pages. Also used to lock pages: `starts` says which paragraphs begin each one. */
export function layoutScreenplay(src: ExportSource, o: Pick<ScreenplayPdfOptions, "paper" | "labels" | "production">, fonts: Fonts): ScriptPage[] {
  const [W, H] = paperSize[o.paper];
  const left = 1.5 * inch;
  const right = W - 1 * inch;
  const actionChars = Math.floor((right - left) / CH);
  const linesPerPage = Math.floor((H - 2 * inch) / LH);
  const lock = o.production?.lock;

  const col: Record<Element, { x: number; chars: number }> = {
    heading: { x: left, chars: actionChars },
    action: { x: left, chars: actionChars },
    character: { x: 3.7 * inch, chars: 38 },
    dialogue: { x: 2.5 * inch, chars: 35 },
    parenthetical: { x: 3.1 * inch, chars: 25 },
    transition: { x: left, chars: actionChars },
  };
  // Dual dialogue: two columns of 28 characters, one from the left margin, one ending at the right one.
  const dualCol = (side: 0 | 1): Record<Speaking, { x: number; chars: number }> => {
    const x = side ? right - 28 * CH : left;
    return {
      character: { x: x + 0.9 * inch, chars: 19 },
      dialogue: { x, chars: 28 },
      parenthetical: { x: x + 0.3 * inch, chars: 24 },
    };
  };

  const runsOf = (p: Paragraph, kind: Element): Run[] => {
    let runs = p.runs.length ? p.runs : text("");
    if (kind === "heading" || kind === "character" || kind === "transition") runs = runs.map((r) => ({ ...r, text: r.text.toUpperCase() }));
    if (kind === "parenthetical") {
      const rev = p.runs.find((r) => r.rev)?.rev;
      runs = [{ text: `(${plain(p).replace(/^\(|\)$/g, "")})`, ...(rev && { rev }) }];
    }
    return runs;
  };

  /* ---- 1. Blocks ---- */
  const scenes = allScenes(src);
  const blocks: Block[] = [];
  let speech = 0;
  let cue = "";
  for (const entry of sceneNumbers(scenes.map((s) => s.id), lock)) {
    if ("omitted" in entry) {
      blocks.push({ kind: "heading", rows: [[{ line: text(o.labels.omitted ?? "OMITTED", { bold: true }), x: left }]], blankBefore: blocks.length ? 2 : 0, sceneNo: entry.label });
      continue;
    }
    const scene = scenes.find((s) => s.id === entry.id)!;
    const paras: Paragraph[] = scene.paragraphs.filter((p) => plain(p) || p.el === "heading");
    if (paras[0]?.el !== "heading") paras.unshift({ el: "heading", runs: text(scene.title), pid: `h:${scene.id}` });
    for (const p of paras) {
      const kind: Element = !p.el || p.el === "panel" ? "action" : p.el;
      const runs = runsOf(p, kind);
      const lines = wrap(runs, col[kind].chars * CH + 0.01, fonts, SIZE);
      const b: Block = { kind, rows: lines.map((line) => [{ line, x: col[kind].x, ...(kind === "transition" && { right: true }) }]), blankBefore: 1, pid: p.pid, runs };
      if (kind === "heading") {
        b.blankBefore = blocks.length ? 2 : 0;
        b.sceneNo = entry.label;
        b.rows = b.rows.map((r) => r.map((part) => ({ ...part, line: part.line.map((run) => ({ ...run, bold: true })) })));
      }
      if (kind === "character") {
        speech++;
        cue = plain(p).toUpperCase();
        if (p.dual) b.dual = true;
      }
      if (kind === "character" || kind === "parenthetical" || kind === "dialogue") {
        b.speech = speech;
        b.cue = cue;
        if (kind !== "character") b.blankBefore = 0;
      }
      blocks.push(b);
    }
  }

  // Each «dual» speech joins the speech before it in one block of two columns, never split.
  for (let i = 0; i < blocks.length; i++) {
    if (!blocks[i].dual) continue;
    let end = i + 1;
    while (end < blocks.length && blocks[end].speech === blocks[i].speech) end++;
    const prev = blocks[i - 1]?.speech;
    if (prev === undefined) continue;
    let start = i - 1;
    while (start > 0 && blocks[start - 1].speech === prev) start--;
    const side = (list: Block[], s: 0 | 1): Row[] =>
      list.flatMap((b) => {
        const c = dualCol(s)[b.kind as Speaking];
        return wrap(b.runs ?? [], c.chars * CH + 0.01, fonts, SIZE).map((line) => [{ line, x: c.x }]);
      });
    const a = side(blocks.slice(start, i), 0);
    const b = side(blocks.slice(i, end), 1);
    const rows: Row[] = Array.from({ length: Math.max(a.length, b.length) }, (_, k) => [...(a[k] ?? []), ...(b[k] ?? [])]);
    blocks.splice(start, end - start, { kind: "dual", rows, blankBefore: blocks[start].blankBefore, pid: blocks[start].pid });
    i = start;
  }

  /* ---- 2. Paginate: one segment per locked page, or the whole script ---- */
  if (!lock) return paginate(blocks, linesPerPage, o.labels, col.character.x).map((p, i) => ({ ...p, label: String(i + 1) }));
  const anchors = anchorPages(blocks.map((b) => b.pid), lock);
  const pages: ScriptPage[] = [];
  lock.pages.forEach((locked, seg) => {
    const own = blocks.filter((_, i) => anchors[i] === seg);
    if (!own.length) return void pages.push({ rows: [], label: locked.label, starts: [], omitted: true });
    paginate(own, linesPerPage, o.labels, col.character.x).forEach((p, k) => pages.push({ ...p, label: k ? `${locked.label}${letters(k - 1)}` : locked.label }));
  });
  return pages;
}

function paginate(blocks: Block[], linesPerPage: number, labels: ScreenplayPdfOptions["labels"], cueX: number): Omit<ScriptPage, "label">[] {
  const pages: Omit<ScriptPage, "label">[] = [];
  let page: Omit<ScriptPage, "label"> = { rows: [], starts: [] };
  let used = 0;
  const newPage = () => {
    pages.push(page);
    page = { rows: [], starts: [] };
    used = 0;
  };
  const put = (parts: Row, sceneNo?: string) => {
    page.rows.push({ parts, ...(sceneNo && { sceneNo }) });
    used++;
  };
  const blank = (n: number) => {
    if (!used) return; // never start a page with blank lines
    for (let k = 0; k < n && used < linesPerPage; k++) put([]);
  };
  const room = () => linesPerPage - used;
  const one = (s: string): Row => [{ line: text(s), x: cueX }];
  const begin = (b: Block) => void (b.pid && page.starts.push(b.pid));

  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    const before = used ? b.blankBefore : 0;
    let need = before + b.rows.length;
    // A heading never ends a page: it takes at least two lines of what follows with it.
    // A cue or a parenthetical takes everything up to the first two lines of dialogue.
    if (b.kind === "heading") {
      const next = blocks[bi + 1];
      if (next) need += next.blankBefore + Math.min(2, next.rows.length);
    } else if (b.kind === "character" || b.kind === "parenthetical") {
      for (let k = bi + 1; k < blocks.length && blocks[k].speech === b.speech; k++) {
        if (blocks[k].kind === "dialogue") {
          // two lines of dialogue, plus the (MORE) line if the speech goes on to the next page
          need += Math.min(2, blocks[k].rows.length) + (blocks[k].rows.length > 2 ? 1 : 0);
          break;
        }
        need += blocks[k].rows.length;
      }
    }
    if (need > room()) {
      const canSplit = (b.kind === "action" || b.kind === "dialogue") && b.rows.length >= 4 && room() - before >= 2 + (b.kind === "dialogue" ? 1 : 0);
      if (!canSplit) {
        // A speech that breaks gets (MORE) at the bottom and NAME (CONT'D) at the top of the next page.
        const midSpeech = b.speech !== undefined && b.kind !== "character" && blocks[bi - 1]?.speech === b.speech;
        if (midSpeech && room() >= 1) put(one(`(${labels.more})`));
        if (used) newPage();
        if (midSpeech) put(one(`${b.cue} (${labels.contd})`));
      } else {
        blank(before);
        begin(b);
        const fit = room() - (b.kind === "dialogue" ? 1 : 0);
        const take = Math.min(fit, b.rows.length - 2);
        for (const r of b.rows.slice(0, take)) put(r);
        if (b.kind === "dialogue") put(one(`(${labels.more})`));
        newPage();
        if (b.kind === "dialogue") put(one(`${b.cue} (${labels.contd})`));
        for (const r of b.rows.slice(take)) put(r);
        continue;
      }
    }
    blank(before);
    begin(b);
    b.rows.forEach((r, k) => put(r, k === 0 ? b.sceneNo : undefined));
  }
  if (page.rows.length) newPage();
  return pages;
}

/** The newest revision colour on a page, if any line on it was revised. */
export function pageRevision(page: ScriptPage): RevisionColour | undefined {
  let best = -1;
  for (const r of page.rows) for (const p of r.parts) for (const run of p.line) if (run.rev) best = Math.max(best, revisionColours.indexOf(run.rev as RevisionColour));
  return best >= 0 ? revisionColours[best] : undefined;
}

export async function screenplayPdf(src: ExportSource, o: ScreenplayPdfOptions): Promise<Uint8Array> {
  const [W, H] = paperSize[o.paper];
  const doc = await newPdf(src.title, src.author, src.language);
  const fonts = await loadFonts(doc, "courier");
  const left = 1.5 * inch;
  const right = W - 1 * inch;
  const top = H - 1 * inch;
  const pages = layoutScreenplay(src, o, fonts);
  const revisions = o.production?.revisions ?? [];
  const revLabel = (c: RevisionColour) => o.labels.revision?.(c, [...revisions].reverse().find((x) => x.colour === c)?.date ?? "") ?? c;

  if (o.titlePage && !o.onlyRevised) {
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
    // The revisions so far, bottom right, as on a production draft's title page.
    revisions.forEach((r, k) => {
      const s = revLabel(r.colour);
      drawLine(p, text(s), right - s.length * CH, 1 * inch + (revisions.length - 1 - k) * LH, fonts, SIZE);
    });
  }
  pages.forEach((pg, n) => {
    const changed = pageRevision(pg);
    if (o.onlyRevised && !changed) return;
    const p: PDFPage = doc.addPage([W, H]);
    // Page numbers from page 2, top right, followed by a full stop, as in the trade.
    if (n > 0 || pg.label !== "1") {
      const label = `${pg.label}.`;
      drawLine(p, text(label), right - label.length * CH, H - 0.5 * inch, fonts, SIZE);
    }
    if (changed) drawLine(p, text(revLabel(changed)), left, H - 0.5 * inch, fonts, SIZE);
    if (pg.omitted) {
      const s = o.labels.omitted ?? "OMITTED";
      drawLine(p, text(s, { bold: true }), (W - s.length * CH) / 2, H / 2, fonts, SIZE);
      return;
    }
    pg.rows.forEach(({ parts, sceneNo }, k) => {
      const y = top - (k + 1) * LH + 3;
      for (const part of parts) {
        const w = part.line.reduce((s, r) => s + r.text.length * CH, 0);
        drawLine(p, part.line, part.right ? right - w : part.x, y, fonts, SIZE);
      }
      if (sceneNo && o.sceneNumbers) {
        drawLine(p, text(sceneNo, { bold: true }), left - 0.6 * inch, y, fonts, SIZE);
        drawLine(p, text(sceneNo, { bold: true }), right + 0.25 * inch, y, fonts, SIZE);
      }
      // A changed line is starred in the right margin.
      if (parts.some((part) => part.line.some((r) => r.rev))) drawLine(p, text("*"), right + 0.7 * inch, y, fonts, SIZE);
    });
  });
  return doc.save();
}

/** Freezes page breaks and scene numbers as they are now: pages 1, 2, 3…, scenes 1, 2, 3… */
export async function lockScreenplay(src: ExportSource, paper: Paper, labels: ScreenplayPdfOptions["labels"]): Promise<ScriptLock> {
  const doc = await newPdf(src.title, src.author, src.language);
  const fonts = await loadFonts(doc, "courier");
  const pages = layoutScreenplay(src, { paper, labels }, fonts);
  return {
    date: new Date().toISOString().slice(0, 10),
    paper,
    scenes: allScenes(src).map((s) => s.id),
    pages: pages.map((p) => ({ label: p.label, pids: p.starts })),
  };
}
