import { inch, type Paper } from "./pdf";
import type { FontId } from "./layout";
import { plain, type ExportSource, type Paragraph, type Run, type Scene } from "./source";
import { ownFlow, type OwnScript } from "../screenplay/own";
import { spokenMinutes, type ScriptFormat } from "../screenplay/formats";

/**
 * Plays, monologues, radio and comics, described once and drawn twice: scriptPdf.ts and scriptDocx.ts.
 * The layout is a list of blocks, each with one or more cells side by side (a number, a name, the text);
 * the renderers wrap and paginate. Films keep their own exporters, with locked pages and revisions.
 *
 * Stage: English plays have the name centred over the line and directions indented in brackets; Italian ones
 * the name in bold capitals at the start of the line and directions in italics. Radio: numbered lines, names in a column,
 * sound and music in underlined capitals. Comics: a new sheet for every comic page, the number of panels
 * in its heading, panels and lettering numbered within the page, as letterers ask.
 */

export interface ScriptLabels {
  writtenBy: string;
  contd: string;
  cast: string;
  sound: string;
  music: string;
  panel: string;
  page: string;
  panels: (n: number) => string;
  duration: (time: string) => string;
}

/** Text beside other text, in points from the left margin. */
export interface Cell {
  runs: Run[];
  x: number;
  w: number;
}
export interface Block {
  cells: Cell[];
  align?: "center" | "right";
  /** Blank lines before it, dropped at the top of a page. */
  before: number;
  /** Never the last thing on a page: what follows comes along. */
  keepNext?: boolean;
  /** Starts a new page. */
  page?: boolean;
  /** What to repeat at the top of the next page when the block breaks ("CATERINA (CONT'D)"). */
  contd?: Block;
}
export interface ScriptLayout {
  font: FontId;
  /** The font Word uses: one every computer has. */
  wordFont: string;
  size: number;
  leading: number;
  /** Points. */
  margins: { left: number; right: number; top: number; bottom: number };
  width: number;
  title: string;
  author: string;
  /** Under the author: the running time. */
  note?: string;
  cast?: { label: string; names: string[] };
  blocks: Block[];
}

const paperWidth: Record<Paper, number> = { a4: 595.28, letter: 612 };
const upper = (runs: Run[]): Run[] => runs.map((r) => ({ ...r, text: r.text.toUpperCase() }));
const bare = (s: string) => s.trim().replace(/^\(|\)$/g, "");
const one = (text: string, style: Omit<Run, "text"> = {}): Run[] => [{ text, ...style }];
/** "CATERINA (fuori campo)" is Caterina. */
const nameOf = (cue: string) => cue.replace(/\s*\([^)]*\)\s*$/, "").trim().toUpperCase();

interface Speech {
  cue: string;
  /** One per paragraph spoken; directions go in brackets in the text they come before. */
  lines: Run[][];
}
type Item = { kind: "speech"; speech: Speech } | { kind: "heading" | "action" | "transition" | "panel"; runs: Run[] };

/** Names, directions and lines gathered into speeches; everything else as it is. */
export function itemsOf(paragraphs: Paragraph[]): Item[] {
  const out: Item[] = [];
  let speech: Speech | null = null;
  let pending: Run[] = [];
  const settle = () => {
    // A direction after the last line closes it.
    if (speech && pending.length) {
      const last = speech.lines.at(-1);
      const tail = pending.map((r) => ({ ...r, text: r.text.trimEnd() }));
      if (last) last.push({ text: " " }, ...tail);
      else speech.lines.push(tail);
    }
    pending = [];
  };
  for (const p of paragraphs) {
    const el = p.el ?? "action";
    const text = plain(p).trim();
    if (!text && el !== "panel") continue;
    if (el === "character") {
      settle();
      speech = { cue: text.toUpperCase(), lines: [] };
      out.push({ kind: "speech", speech });
    } else if (el === "parenthetical" || el === "dialogue") {
      if (!speech) out.push({ kind: "speech", speech: (speech = { cue: "", lines: [] }) });
      if (el === "parenthetical") pending.push({ text: `(${bare(text)}) `, italic: true });
      else {
        speech.lines.push([...pending, ...p.runs]);
        pending = [];
      }
    } else {
      settle();
      speech = null;
      out.push({ kind: el, runs: p.runs });
    }
  }
  settle();
  return out;
}

/** The characters, in order of appearance. */
export function castOf(src: ExportSource): string[] {
  const names = new Set<string>();
  for (const c of src.chapters)
    for (const s of c.scenes)
      for (const p of s.paragraphs) if (p.el === "character" && plain(p).trim()) names.add(nameOf(plain(p)));
  return [...names];
}

const clock = (minutes: number) => {
  const s = Math.round((minutes * 60) / 5) * 5;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** A format of the writer's own: every paragraph as its element says (screenplay/own.ts). */
function ownBlocks(scene: Scene, own: OwnScript, W: number, first: boolean, labels: ScriptLabels): Block[] {
  const numbers: Partial<Record<string, number>> = {};
  const out: Block[] = [];
  const empty = ownFlow(own).empty;
  let cueOf: Block | undefined;
  for (const p of scene.paragraphs) {
    const el = p.el && own.elements[p.el] ? p.el : empty;
    const look = own.elements[el]!;
    const words = plain(p).trim();
    const n = (numbers[el] ?? 0) + 1;
    // An empty numbered line still counts, as an empty panel does.
    if (!words && !look.prefix?.includes("#")) continue;
    numbers[el] = n;
    const style = (r: Run): Run => ({
      ...r,
      text: look.upper ? r.text.toUpperCase() : r.text,
      ...(look.bold && { bold: true }),
      ...(look.italic && { italic: !r.italic }),
      ...(look.underline && { underline: true }),
    });
    const body = look.brackets ? [{ text: "(" }, { text: bare(words) }, { text: ")" }] : p.runs;
    const runs = [...(look.prefix ? [{ text: look.prefix.replace(/#/g, String(n)) }] : []), ...body].map(style);
    const x = (look.left / 100) * W;
    const block: Block = {
      cells: [{ runs, x, w: W - x - (look.right / 100) * W }],
      before: out.length ? look.before : first ? 0 : Math.max(look.before, 1),
      ...(look.align !== "left" && { align: look.align }),
      ...((el === "heading" || el === "character" || el === "parenthetical") && { keepNext: true }),
      ...(!out.length && own.pages && !first && { page: true }),
    };
    if (el === "character") cueOf = { ...block, before: 0, cells: [{ ...block.cells[0], runs: [...runs, style({ text: ` (${labels.contd})` })] }] };
    else if (el === "dialogue" && cueOf) block.contd = cueOf;
    else if (el !== "parenthetical") cueOf = undefined;
    out.push(block);
  }
  // Nothing follows the last one: it has nothing to stay with.
  if (out.length) delete out[out.length - 1].keepNext;
  return out;
}

export function layoutScript(src: ExportSource, paper: Paper, labels: ScriptLabels): ScriptLayout {
  const own = src.ownScript;
  const format = (src.scriptFormat ?? "stage") as Exclude<ScriptFormat, "film">;
  const italian = src.language.startsWith("it");
  const serif = own ? own.font === "literata" : format === "stage" || format === "monologue";
  const margins = { left: (format === "stage" ? 1.5 : 1.25) * inch, right: 1 * inch, top: 1 * inch, bottom: 1 * inch };
  const W = paperWidth[paper] - margins.left - margins.right;
  const blocks: Block[] = [];
  const full = (runs: Run[], extra: Partial<Block> = {}, x = 0, w = W - x): Block => ({ cells: [{ runs, x, w }], before: 1, ...extra });
  let serial = 0;

  const stage = (it: Item) => {
    if (it.kind === "heading") return void blocks.push(full(upper(it.runs).map((r) => ({ ...r, bold: true })), { align: "center", before: 2, keepNext: true }));
    if (it.kind === "transition") return void blocks.push(full(upper(it.runs), { align: "center", before: 2 }));
    if (it.kind !== "speech") {
      const bracketed = [{ text: "(" }, ...it.runs, { text: ")" }];
      return void blocks.push(italian ? full(it.runs.map((r) => ({ ...r, italic: !r.italic }))) : full(bracketed, {}, 2 * inch, W - 2 * inch));
    }
    const { cue, lines } = it.speech;
    if (italian) {
      const hang = 0.3 * inch;
      (lines.length ? lines : [[]]).forEach((runs, i) =>
        blocks.push(
          i || !cue
            ? full(runs, { before: i ? 0 : 1 }, hang)
            : // The name opens the line, and what follows hangs under it.
              { cells: [{ runs: [{ text: `${cue} `, bold: true }, ...runs], x: 0, w: W }], before: 1 },
        ),
      );
      return;
    }
    const head = (s: string): Block => full(one(s), { align: "center", keepNext: true });
    if (cue) blocks.push(head(cue));
    lines.forEach((runs, i) => blocks.push(full(runs, { before: i || cue ? 0 : 1, ...(cue && { contd: head(`${cue} (${labels.contd})`) }) })));
  };

  const monologue = (it: Item) => {
    if (it.kind === "heading") return void blocks.push(full(it.runs.map((r) => ({ ...r, bold: true })), { align: "center", before: 2, keepNext: true }));
    if (it.kind !== "speech") return void blocks.push(full(it.runs.map((r) => ({ ...r, italic: true }))));
    if (it.speech.cue) blocks.push(full(one(it.speech.cue, { bold: true }), { keepNext: true }));
    for (const runs of it.speech.lines) blocks.push(full(runs));
  };

  const radioNo = 0.5 * inch;
  const radioName = 1.6 * inch;
  const radio = (it: Item) => {
    if (it.kind === "heading") return void blocks.push(full(upper(it.runs).map((r) => ({ ...r, bold: true })), { before: 2, keepNext: true }));
    const textX = radioNo + radioName;
    const row = (name: string, runs: Run[], i = 0): Block => ({
      cells: [
        ...(i ? [] : [{ runs: one(`${++serial}.`), x: 0, w: radioNo }, { runs: one(name), x: radioNo, w: radioName - 6 }]),
        { runs, x: textX, w: W - textX },
      ],
      before: i ? 0 : 1,
    });
    if (it.kind !== "speech") {
      const name = it.kind === "transition" ? labels.music : labels.sound;
      // "SUONO: porta che sbatte" already says what it is.
      const runs = upper(it.runs);
      const stripped = runs.map((r, i) => (i ? r : { ...r, text: r.text.replace(/^(SUONO|RUMORE|SOUND|SFX|FX|MUSICA|MUSIC):\s*/, "") }));
      return void blocks.push(row(`${name}:`, stripped.map((r) => ({ ...r, underline: true }))));
    }
    const { cue, lines } = it.speech;
    (lines.length ? lines : [[]]).forEach((runs, i) => blocks.push(row(cue ? `${cue}:` : "", runs, i)));
  };

  const comic = (scene: Scene, pageNo: number, first: boolean) => {
    const items = itemsOf(scene.paragraphs);
    const count = items.filter((i) => i.kind === "panel").length;
    const title = items.find((i) => i.kind === "heading");
    const name = title && title.kind !== "speech" ? title.runs.map((r) => r.text).join("").toUpperCase() : `${labels.page} ${pageNo}`;
    blocks.push(full(one(`${name} (${labels.panels(count)})`, { bold: true }), { before: 0, keepNext: true, page: !first }));
    let panel = 0;
    let letter = 0;
    const noX = 0.35 * inch;
    const nameX = noX + 0.4 * inch;
    const textX = nameX + 1.6 * inch;
    for (const it of items) {
      if (it.kind === "panel") blocks.push(full([{ text: `${labels.panel} ${++panel}. `, bold: true }, ...it.runs], { before: 2 }));
      else if (it.kind === "speech")
        for (const runs of it.speech.lines)
          blocks.push({
            cells: [
              { runs: one(String(++letter)), x: noX, w: nameX - noX },
              { runs: one(it.speech.cue ? `${it.speech.cue}:` : ""), x: nameX, w: textX - nameX - 6 },
              { runs, x: textX, w: W - textX },
            ],
            before: 1,
          });
      else if (it.kind !== "heading") blocks.push(full(it.runs));
    }
  };

  let pageNo = 0;
  let afterMatter = false;
  for (const ch of src.chapters) {
    const start = blocks.length;
    // Acts, parts and episodes open a page.
    if (ch.title) blocks.push(full(one(ch.title.toUpperCase(), { bold: true }), { align: "center", before: 0, keepNext: true, page: start > 0 }));
    ch.scenes.forEach((scene, i) => {
      if (ch.matter) {
        for (const p of scene.paragraphs) if (plain(p).trim()) blocks.push(full(p.runs));
      } else if (own) blocks.push(...ownBlocks(scene, own, W, !blocks.length || (!!ch.title && i === 0), labels));
      else if (format === "comic") comic(scene, ++pageNo, !blocks.length || (!!ch.title && i === 0));
      else {
        const items = itemsOf(scene.paragraphs);
        // A scene without a heading takes its name from the binder; a monologue has no need of one.
        if (format !== "monologue" && items[0]?.kind !== "heading") items.unshift({ kind: "heading", runs: one(scene.title) });
        items.forEach({ stage, monologue, radio }[format]);
      }
    });
    // Front and back matter keeps its own page.
    if (start && blocks[start] && (ch.matter || afterMatter)) blocks[start].page = true;
    afterMatter = !!ch.matter;
  }

  const cast = own ? (own.base === "stage" || own.base === "radio" ? castOf(src) : []) : format === "stage" || format === "radio" ? castOf(src) : [];
  const minutes = src.chapters.flatMap((c) => c.scenes).reduce((n, s) => n + spokenMinutes(s.paragraphs.map((p) => `<p data-sp="${p.el ?? ""}">${plain(p).replace(/[<>&]/g, " ")}</p>`).join("")), 0);
  return {
    font: serif ? "literata" : "courier",
    wordFont: serif ? "Times New Roman" : "Courier New",
    size: serif ? 11.5 : 12,
    leading: !own && format === "monologue" ? 20 : serif ? 15.5 : 13,
    margins,
    width: W,
    title: src.title,
    author: src.author,
    ...((own ? own.base === "monologue" || own.base === "radio" : format === "monologue" || format === "radio") && minutes > 0 && { note: labels.duration(clock(minutes)) }),
    ...(cast.length > 0 && { cast: { label: labels.cast, names: cast } }),
    blocks,
  };
}
