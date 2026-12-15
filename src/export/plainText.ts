import { BULLET_GLYPH, counterText, isOrdered, type BulletMarker, type OrderedMarker } from "../editor/lists";
import { compile } from "./compile";
import { plain, withEndnotes, type ExportSource, type Paragraph, type Run } from "./source";

/**
 * The book as plain text (UTF-8, "\n" line endings), for any editor, e-mail or submission form.
 * Chapter titles in capitals, scene breaks as a centred "*  *  *", lists with their markers,
 * notes as [1] with their text at the end of each chapter, tables as tab-separated rows.
 */

export interface PlainTextLabels {
  /** The word before a picture's description: "[Picture: the lighthouse]". */
  picture: string;
}

/** Lines are not wrapped; this is only the width the scene break is centred in. */
const WIDTH = 72;
const BREAK = "*  *  *";
const centred = (s: string) => " ".repeat(Math.max(0, Math.floor((WIDTH - s.length) / 2))) + s;

/** Plain text keeps no marks: a link shows its address after its words, a note its number in brackets. */
const text = (runs: Run[]) =>
  runs
    .map((r) => {
      if (r.sup) return `[${r.text}]`;
      if (r.href && r.href !== r.text && !r.href.startsWith("#")) return `${r.text} (${r.href})`;
      return r.text;
    })
    .join("");

// Unmarked lists change their sign with depth, as in the Word export.
const DEFAULT_BULLETS: BulletMarker[] = ["disc", "dash", "circle"];
const DEFAULT_NUMBERS: OrderedMarker[] = ["1.", "a.", "i."];
function markerText(p: Paragraph): string {
  const depth = p.depth ?? 0;
  const m = p.marker ?? (p.style === "ordered" ? DEFAULT_NUMBERS[depth % 3] : DEFAULT_BULLETS[depth % 3]);
  return isOrdered(m) ? counterText(m, p.num ?? 1) : BULLET_GLYPH[m];
}

/** One block of text and the list it belongs to: items of the same list follow each other without a blank line. */
interface Block {
  text: string;
  list?: number;
}

function blocks(ps: Paragraph[], labels: PlainTextLabels): Block[] {
  const out: Block[] = [];
  // Where the text of the current item starts at each depth, for its further paragraphs.
  const hang: number[] = [];
  let list = 0;
  let kind = "";
  for (const p of ps) {
    const isList = p.style === "bullet" || p.style === "ordered";
    // A new list starts after any other block, or where another kind of list starts.
    const k = `${p.style}${p.marker ?? ""}`;
    if (isList && !(out[out.length - 1]?.list === list && (p.cont || (p.depth ?? 0) > 0 || k === kind))) list++;
    if (isList && !p.cont && !(p.depth ?? 0)) kind = k;
    if (p.style === "break") out.push({ text: centred(BREAK) });
    else if (p.picture) out.push({ text: `[${labels.picture}${p.picture.alt ? `: ${p.picture.alt}` : ""}]` });
    else if (p.table) out.push({ text: p.table.rows.map((r) => r.map((c) => text(c).replace(/\t/g, " ")).join("\t")).join("\n") });
    else if (isList) {
      const depth = p.depth ?? 0;
      const lead = "    ".repeat(depth);
      if (p.cont) out.push({ text: " ".repeat(hang[depth] ?? lead.length + 2) + text(p.runs), list });
      else {
        const m = markerText(p);
        hang[depth] = lead.length + m.length + 1;
        out.push({ text: `${lead}${m} ${text(p.runs)}`, list });
      }
    } else if (p.style === "quote") out.push({ text: `    ${text(p.runs)}` });
    else if (p.anchor) {
      // A note at the end of the chapter: "1. " becomes "[1] ".
      const n = (p.runs[0]?.text ?? "").replace(/\.\s*$/, "").trim();
      out.push({ text: `[${n}] ${text(p.runs.slice(1))}` });
    } else if (plain(p)) out.push({ text: text(p.runs) });
  }
  return out;
}

const join = (bs: Block[]) => bs.map((b, i) => (i === 0 ? "" : b.list && bs[i - 1].list === b.list ? "\n" : "\n\n") + b.text).join("");

export function toPlainText(source: ExportSource, labels: PlainTextLabels): string {
  const src = withEndnotes(compile(source, false));
  const parts: string[] = [];
  parts.push([src.title, src.author].filter(Boolean).join("\n"));
  src.chapters.forEach((ch, ci) => {
    const body: Block[] = [];
    const before = ci > 0 && !ch.matter && !src.chapters[ci - 1].matter;
    if (before && ch.separator && ch.title) body.push({ text: centred(ch.separator) });
    if (ch.title) body.push({ text: ch.title.toUpperCase() });
    else if (before) body.push({ text: centred(ch.separator ?? BREAK) });
    ch.scenes.forEach((s, si) => {
      // The notes at the end of the chapter come after a heading of their own, not a scene break.
      if (s.id.startsWith("notes-")) {
        body.push({ text: s.title.toUpperCase() });
        body.push(...blocks(s.paragraphs.slice(1), labels));
        return;
      }
      if (si > 0 && (!s.titled || s.separator !== undefined)) body.push({ text: centred(s.separator ?? BREAK) });
      if (s.titled) body.push({ text: s.title });
      body.push(...blocks(s.paragraphs, labels));
    });
    if (body.length) parts.push(join(body));
  });
  return parts.join("\n\n\n") + "\n";
}
