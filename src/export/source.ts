import { readTabs, toCm, type TabStop } from "../editor/paragraphFormat";
import type { OwnScript } from "../screenplay/own";
import { markerOf, type ListMarker } from "../editor/lists";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { isDesktop } from "../desktop/tauriFs";
import { matters, type BinderNode, type Matter } from "../data/sample";
import { sectionTypeOf, type SectionLevel, type SectionType } from "../project/sections";
import type { TypeStyle } from "../editor/styles";
import type { Element } from "../screenplay/elements";
import type { ScriptFormat } from "../screenplay/formats";
import type { Shot } from "../storyboard/types";
import type { CitedWork } from "../project/format";

/** What every export starts from: the manuscript in reading order, already parsed. */

export interface Run {
  text: string;
  italic?: boolean;
  bold?: boolean;
  /** Screenplay revision colour the text was written in (blue, pink…). */
  rev?: string;
  /** A footnote reference: the run carries the note, its text is empty until it is numbered. */
  note?: string;
  /** Drawn small and raised: a note's number. */
  sup?: boolean;
  /** With `sup`: the id of the note it points to, for formats with links. */
  ref?: string;
  underline?: boolean;
  strike?: boolean;
  highlight?: boolean;
  /** Lowered and small: H₂O. */
  sub?: boolean;
  /** A link's address. */
  href?: string;
  /** The writer's character style (editor/styles.ts), by id. */
  cstyle?: string;
  /** Set by hand on these words, or worked out from their styles (see compile.ts): font, points, "#rrggbb". */
  font?: string;
  size?: number;
  color?: string;
  caps?: "upper" | "small";
  /** PDF only: a tab, as the points it takes on its line. */
  gap?: number;
}

/** How a paragraph should look beyond the layout: the part of a style that applies to it. */
export type Look = Omit<TypeStyle, "id" | "name" | "kind"> & Placement;

/** Set with the ruler on one paragraph: centimetres from the edges of the text, over the em of the styles. */
export interface Placement {
  left?: number;
  right?: number;
  firstLine?: number;
  tabs?: TabStop[];
  /** The paragraph starts a new page. */
  newPage?: boolean;
}
/** Where a tab goes when the paragraph has no stop after it: every 1.25 cm, as on the page. */
export const TAB_CM = 1.25;

/** A prose paragraph's role: heading inside a scene, quotation, list item, scene break. */
export type ParaStyle = "h2" | "h3" | "quote" | "bullet" | "ordered" | "break";
export interface Picture {
  /** data: URL. */
  src: string;
  alt: string;
}
export interface Table {
  header: boolean;
  /** Rows of cells; each cell is its runs (paragraphs inside a cell are joined by line breaks). */
  rows: Run[][][];
}
export interface Paragraph {
  runs: Run[];
  /** Screenplay element, or undefined for prose. */
  el?: Element;
  /** Screenplay paragraph id, stable through edits. */
  pid?: string;
  /** A character cue speaking at the same time as the previous one (dual dialogue). */
  dual?: boolean;
  /** A note at the end of a chapter: its id, which the number in the text links to. */
  anchor?: string;
  style?: ParaStyle;
  /** For list items: the number (ordered lists) and the nesting depth, from 0. */
  num?: number;
  depth?: number;
  /** A further paragraph of the same list item. */
  cont?: boolean;
  /** The list's marker when it is not the plain bullet or "1.": "circle", "a)", "I."... */
  marker?: ListMarker;
  align?: "center" | "right" | "justify";
  /** A picture on its own line (the paragraph has no runs). */
  picture?: Picture;
  /** A table (the paragraph has no runs). */
  table?: Table;
  /** The writer's paragraph style, by id; "h3" for the third heading, which shares `style` with the second. */
  styleId?: string;
  /** Spacing set by hand on this paragraph: lines as a multiple of the size, points after it. */
  direct?: Pick<Look, "leading" | "spaceAfter" | keyof Placement>;
}
export interface Scene {
  id: string;
  title: string;
  paragraphs: Paragraph[];
  /** Its section type; `folder` when it is the text of a folder, before what the folder holds. */
  section?: string;
  folder?: boolean;
  /** Worked out by `compile` from the section type and the layout: see `placed`. */
  titled?: boolean;
  page?: boolean;
  separator?: string;
}
export interface Chapter {
  /** Empty when scenes sit directly in the manuscript, outside any folder. */
  title: string;
  /** Folder depth: 0 = part or chapter at the top, 1 = chapter inside a part… */
  depth: number;
  scenes: Scene[];
  /** A page before or after the book (dedication, acknowledgements...), not a chapter. */
  matter?: Matter;
  /** Its section type, and whether that is a part or a chapter. */
  section?: string;
  level?: SectionLevel;
  /** Worked out by `compile`: its title is not shown, it starts a page or does not, the mark before it. */
  hidden?: boolean;
  page?: boolean;
  separator?: string;
}

/** A find and replace applied to the text of the book on its way out; the project's text stays as it is. */
export interface Replacement {
  find: string;
  replace: string;
}

export interface ExportSource {
  title: string;
  author: string;
  language: string;
  kind: "novel" | "screenplay" | "essay";
  /** What kind of script a screenplay is; absent: film. */
  scriptFormat?: ScriptFormat;
  /** A script format of the writer's own, drawn instead of scriptFormat (see screenplay/own.ts). */
  ownScript?: OwnScript;
  chapters: Chapter[];
  /** Works cited, by Zotero key, and the headings for notes and bibliography in the book's language. */
  references?: Record<string, CitedWork>;
  noteLabels?: { notes: string; bibliography: string };
  /** Zotero keys cited in the manuscript, in order of first use. */
  cited?: string[];
  storyboards: Record<string, Shot[]>;
  words: number;
  /** The project's typographic styles; without them, the ones every project starts with. */
  styles?: TypeStyle[];
  /** Applied to every prose format. */
  replacements?: Replacement[];
  /** The project's section types, with the choices of the layout. */
  sections?: SectionType[];
  /** The day <$date> stands for; today when absent. */
  today?: Date;
  /** Leaves the placeholders as they were typed (single items, not a book). */
  asTyped?: boolean;
  /** The manuscript as the binder has it, for the formats that list items rather than set a book. */
  nodes?: BinderNode[];
  /** Names of statuses, labels and keywords, by id. */
  names?: { statuses: Record<string, string>; labels: Record<string, string>; keywords: Record<string, string>; fields?: { id: string; name: string }[] };
}

/** The DOM element (Element alone is the screenplay element here). */
type DomElement = globalThis.Element;

interface Marks {
  italic: boolean;
  bold: boolean;
  underline: boolean;
  strike: boolean;
  highlight: boolean;
  sup: boolean;
  sub: boolean;
  href?: string;
  rev?: string;
  cstyle?: string;
  font?: string;
  size?: number;
  color?: string;
}
const NO_MARKS: Marks = { italic: false, bold: false, underline: false, strike: false, highlight: false, sup: false, sub: false };
const sameMarks = (r: Run, m: Marks) =>
  r.note === undefined && !!r.italic === m.italic && !!r.bold === m.bold && !!r.underline === m.underline && !!r.strike === m.strike && !!r.highlight === m.highlight && !!r.sup === m.sup && !!r.sub === m.sub && r.href === m.href && r.rev === m.rev && r.cstyle === m.cstyle && r.font === m.font && r.size === m.size && r.color === m.color;

/** "13pt" or "17px" in points. */
export function points(v: string | null | undefined): number | undefined {
  const m = /^([\d.]+)(pt|px)?$/.exec((v ?? "").trim());
  return m ? Math.round(Number(m[1]) * (m[2] === "px" ? 0.75 : 1) * 100) / 100 || undefined : undefined;
}
/** A CSS colour as "#rrggbb"; names and variables are left to the layout. */
export function hexColor(v: string | null | undefined): string | undefined {
  const s = (v ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${[...s.slice(1)].map((c) => c + c).join("")}`;
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(s);
  return m ? `#${m.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}` : undefined;
}
/** The first family of a font stack, without quotes. */
export const fontFace = (v: string | null | undefined) => (v ?? "").split(",")[0].trim().replace(/^["']|["']$/g, "") || undefined;
/** One declaration of an inline style. */
const css = (el: globalThis.Element, name: string) =>
  (el.getAttribute("style") ?? "")
    .split(";")
    .map((d) => [d.slice(0, d.indexOf(":")).trim().toLowerCase(), d.slice(d.indexOf(":") + 1).trim()])
    .find(([k]) => k === name)?.[1];

/** The runs of one block: text with its marks, and footnotes. */
function runsOf(block: Node): Run[] {
  const runs: Run[] = [];
  const walk = (n: Node, m: Marks) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const text = (n.textContent ?? "").replace(/\s+/g, " ");
      if (!text) return;
      const last = runs[runs.length - 1];
      if (last && sameMarks(last, m)) last.text += text;
      else
        runs.push({
          text,
          ...(m.italic && { italic: true }),
          ...(m.bold && { bold: true }),
          ...(m.underline && { underline: true }),
          ...(m.strike && { strike: true }),
          ...(m.highlight && { highlight: true }),
          ...(m.sup && { sup: true }),
          ...(m.sub && { sub: true }),
          ...(m.href && { href: m.href }),
          ...(m.cstyle && { cstyle: m.cstyle }),
          ...(m.font && { font: m.font }),
          ...(m.size && { size: m.size }),
          ...(m.color && { color: m.color }),
          ...(m.rev && { rev: m.rev }),
        });
      return;
    }
    if (!(n instanceof HTMLElement)) return;
    const tag = n.tagName;
    if (tag === "SUP" && n.hasAttribute("data-note")) {
      runs.push({ text: "", note: n.getAttribute("data-note") ?? "" });
      return;
    }
    if (tag === "SPAN" && n.hasAttribute("data-tab")) {
      const last = runs[runs.length - 1];
      if (last && last.note === undefined) last.text += "\t";
      else runs.push({ text: "\t" });
      return;
    }
    if (tag === "BR") {
      walk(document.createTextNode(" "), m);
      return;
    }
    // Annotations are the writer's notes inside the text: never in the book.
    if (tag === "SPAN" && n.hasAttribute("data-annotation")) return;
    const next: Marks = {
      italic: m.italic || tag === "EM" || tag === "I",
      bold: m.bold || tag === "STRONG" || tag === "B",
      underline: m.underline || tag === "U",
      strike: m.strike || tag === "S" || tag === "DEL" || tag === "STRIKE",
      highlight: m.highlight || tag === "MARK",
      href: tag === "A" ? (n.getAttribute("href") ?? undefined) : m.href,
      rev: n.dataset.rev || m.rev,
      sup: m.sup || tag === "SUP",
      sub: m.sub || tag === "SUB",
      cstyle: n.getAttribute("data-cstyle") ?? m.cstyle,
      font: fontFace(css(n, "font-family")) ?? m.font,
      size: points(css(n, "font-size")) ?? m.size,
      color: hexColor(css(n, "color")) ?? m.color,
    };
    for (const c of n.childNodes) walk(c, next);
  };
  // The block itself gives no marks: its own style belongs to the paragraph.
  for (const c of block.childNodes) walk(c, NO_MARKS);
  if (runs.length) {
    // Spaces at the ends go, tabs stay.
    runs[0].text = runs[0].text.replace(/^ +/, "");
    runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/ +$/, "");
  }
  return runs.filter((r) => r.text || r.note !== undefined);
}

/** Line spacing and space after, set by hand on the paragraph ("1.5", "0.6em"). */
const directOf = (el: DomElement): Paragraph["direct"] => {
  const leading = parseFloat(css(el, "line-height") ?? "");
  const after = css(el, "margin-bottom") ?? "";
  const n = parseFloat(after);
  // em are taken at 12 points, the usual body size.
  const spaceAfter = Number.isNaN(n) ? undefined : after.endsWith("em") ? n * 12 : points(after);
  const cm = (name: string, value: string) => ((v) => (v === null ? {} : { [name]: v }))(toCm(css(el, value)));
  const tabs = readTabs(el.getAttribute("data-tabs"));
  const direct: NonNullable<Paragraph["direct"]> = {
    ...(leading && { leading }),
    ...(spaceAfter !== undefined && { spaceAfter }),
    ...cm("left", "margin-left"),
    ...cm("right", "margin-right"),
    ...cm("firstLine", "text-indent"),
    ...(tabs.length && { tabs }),
    ...(css(el, "break-before") === "page" && { newPage: true }),
  };
  return Object.keys(direct).length ? direct : undefined;
};

const alignOf = (el: DomElement): Paragraph["align"] => {
  const a = /text-align:\s*(center|right|justify)/.exec(el.getAttribute("style") ?? "")?.[1];
  return a as Paragraph["align"];
};

/**
 * A scene's HTML as export paragraphs, in reading order: text with italics, bold, underline, strikethrough,
 * highlights, links and notes; headings, quotations, list items, scene breaks, pictures and tables.
 */
export function parseHtml(html: string): Paragraph[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const out: Paragraph[] = [];

  // A page break on an empty line belongs to the text after it, which has no line to lose.
  let turn = false;
  const textBlock = (b: DomElement, extra: Partial<Paragraph> = {}) => {
    const runs = runsOf(b);
    const data = (b as HTMLElement).dataset;
    const el = data.sp as Paragraph["el"];
    const align = alignOf(b);
    const styleId = b.getAttribute("data-style");
    let direct = directOf(b);
    // Items keep the place their list gives them.
    if (direct && (extra.style === "bullet" || extra.style === "ordered")) {
      const { left: _l, right: _r, firstLine: _f, ...rest } = direct;
      direct = Object.keys(rest).length ? rest : undefined;
    }
    if (!runs.length && direct?.newPage) turn = true;
    else if (turn && runs.length) {
      direct = { ...direct, newPage: true };
      turn = false;
    }
    if (runs.length || el)
      out.push({ runs, ...(el && { el }), ...(data.pid && { pid: data.pid }), ...(data.dual === "true" && { dual: true }), ...(align && { align }), ...(styleId && { styleId }), ...(direct && { direct }), ...extra });
  };
  const pictures = (b: DomElement) => {
    for (const img of b.querySelectorAll("img")) {
      const src = img.getAttribute("src") ?? "";
      if (src.startsWith("data:")) out.push({ runs: [], picture: { src, alt: img.getAttribute("alt") ?? "" } });
    }
  };
  const list = (l: DomElement, depth: number) => {
    const ordered = l.tagName === "OL";
    const m = markerOf(l);
    const marker = m === "disc" || m === "1." ? {} : { marker: m };
    let num = Number(l.getAttribute("start") ?? 1);
    for (const li of l.children) {
      if (li.tagName !== "LI") continue;
      let first = true;
      for (const c of li.children) {
        if (c.tagName === "UL" || c.tagName === "OL") list(c, depth + 1);
        else if (first) {
          textBlock(c, { style: ordered ? "ordered" : "bullet", depth, ...marker, ...(ordered && { num }) });
          first = false;
        } else textBlock(c, { style: ordered ? "ordered" : "bullet", depth, ...marker, cont: true });
      }
      if (first) textBlock(li, { style: ordered ? "ordered" : "bullet", depth, ...marker, ...(ordered && { num }) });
      num++;
    }
  };
  const table = (t: DomElement) => {
    const rows: Run[][][] = [];
    for (const tr of t.querySelectorAll("tr")) {
      rows.push(
        [...tr.children]
          .filter((c) => c.tagName === "TD" || c.tagName === "TH")
          .map((cell) => {
            const ps = cell.querySelectorAll("p");
            const blocks = ps.length ? [...ps] : [cell];
            return blocks.flatMap((b, i) => (i ? [{ text: " / " }, ...runsOf(b)] : runsOf(b)));
          }),
      );
    }
    const header = !!t.querySelector("tr")?.querySelector("th");
    if (rows.length) out.push({ runs: [], table: { header, rows } });
  };
  const block = (b: DomElement) => {
    switch (b.tagName) {
      case "H1":
      case "H2":
        return textBlock(b, { style: "h2" });
      case "H3":
      case "H4":
        return textBlock(b, { style: "h3", ...(b.tagName === "H4" && { styleId: "h3" }) });
      case "BLOCKQUOTE":
        for (const c of b.children) c.tagName === "P" ? textBlock(c, { style: "quote" }) : block(c);
        return;
      case "UL":
      case "OL":
        return list(b, 0);
      case "TABLE":
        return table(b);
      case "HR":
        return void out.push({ runs: [], style: "break" });
      case "IMG": {
        const src = b.getAttribute("src") ?? "";
        if (src.startsWith("data:")) out.push({ runs: [], picture: { src, alt: b.getAttribute("alt") ?? "" } });
        return;
      }
      default:
        if (b.querySelector("img")) {
          pictures(b);
          if ((b.textContent ?? "").trim()) textBlock(b);
          return;
        }
        if (b.tagName === "DIV" && b.children.length) {
          for (const c of b.children) block(c);
          return;
        }
        return textBlock(b);
    }
  };
  for (const b of doc.body.children) block(b);
  return out;
}

export const plain = (p: Paragraph) => p.runs.map((r) => r.text).join("");

/** Zotero keys cited anywhere in the manuscript (notes and in-text citations), in order of first use. */
export function citedIn(docs: string[]): string[] {
  const keys = new Set<string>();
  for (const html of docs) for (const m of html.matchAll(/data-cite="([^"]+)"/g)) keys.add(m[1]);
  return [...keys];
}

/** The bibliography: the cited works the writer has, sorted as a reader looks them up. */
export function bibliography(src: ExportSource, keys: string[]): string[] {
  const refs = src.references ?? {};
  return keys
    .map((k) => refs[k]?.bib || refs[k]?.citation)
    .filter((b): b is string => !!b)
    .sort((a, b) => a.localeCompare(b, src.language));
}

/** Where the bibliography goes: after the last chapter, before the acknowledgements and the note on the author. */
export function bibliographyAt(chapters: Chapter[]): number {
  let at = chapters.length;
  while (at > 0 && (chapters[at - 1].matter === "acknowledgements" || chapters[at - 1].matter === "about")) at--;
  return at;
}

/**
 * Notes for formats with no footnotes of their own (PDF, EPUB): each note becomes a raised number,
 * counted from 1 in every chapter, and its text goes to a "Notes" page at the end of the chapter.
 * The bibliography, if anything was cited, closes the book.
 */
export function withEndnotes(src: ExportSource, cited: string[] = src.cited ?? []): ExportSource {
  const label = src.noteLabels ?? { notes: "Notes", bibliography: "Bibliography" };
  const chapters: Chapter[] = src.chapters.map((ch, ci) => {
    let n = 0;
    const notes: Paragraph[] = [];
    const scenes = ch.scenes.map((s) => ({
      ...s,
      paragraphs: s.paragraphs.map((p) => ({
        ...p,
        runs: p.runs.map((r) => {
          if (r.note === undefined) return r;
          n++;
          const ref = `note-${ci + 1}-${n}`;
          notes.push({ runs: [{ text: `${n}. ` }, { text: r.note }], anchor: ref });
          return { text: String(n), sup: true, ref };
        }),
      })),
    }));
    if (notes.length) scenes.push({ id: `notes-${ci}`, title: label.notes, paragraphs: [{ runs: [{ text: label.notes, bold: true }] }, ...notes] });
    return { ...ch, scenes };
  });
  const bib = bibliography(src, cited);
  if (bib.length)
    chapters.splice(bibliographyAt(chapters), 0, { title: label.bibliography, depth: 0, scenes: [{ id: "bibliography", title: label.bibliography, paragraphs: bib.map((b) => ({ runs: [{ text: b }] })) }] });
  return { ...src, chapters };
}

/** Pages that open with their own title, like a chapter; the others show only their text. */
export const titledMatter = (m: Matter) => m === "preface" || m === "acknowledgements" || m === "about";
export const isBack = (m: Matter) => m === "acknowledgements" || m === "about";

/**
 * Folders become chapters (nested folders keep their depth); scenes are the text inside them. Items left
 * out of the book are skipped. Pages marked as front or back matter are lifted out of wherever they sit:
 * copyright, dedication, epigraph and preface open the book, acknowledgements and the author's note close it.
 */
export function chaptersOf(nodes: BinderNode[], docs: Record<string, string>, types: SectionType[] = []): Chapter[] {
  const chapters: Chapter[] = [];
  const matter: (Chapter & { matter: Matter })[] = [];
  const sceneOf = (n: BinderNode): Scene => ({ id: n.id, title: n.title, paragraphs: parseHtml(docs[n.id] ?? "") });
  /** The folder's own text, if it has any. */
  const ownText = (n: BinderNode): Scene[] => {
    const paragraphs = parseHtml(docs[n.id] ?? "");
    return paragraphs.length ? [{ id: n.id, title: "", paragraphs, folder: true }] : [];
  };
  /** A folder that holds nothing but such pages is the writer's own drawer for them, not a chapter. */
  const onlyMatter = (n: BinderNode): boolean =>
    !!n.children?.length && n.children.every((c) => (c.kind === "folder" ? onlyMatter(c) : !!c.matter)) && !ownText(n).length;
  const walk = (list: BinderNode[], depth: number, current: Chapter | null) => {
    let cur = current;
    const open = (ch: Chapter) => (chapters.push(ch), ch);
    for (const n of list) {
      // Left out of the book by the writer (Scrivener's "Include in Compile" off), with all it holds.
      if (n.compile === false) continue;
      const type = sectionTypeOf(n, types);
      if (n.kind === "folder") {
        if (onlyMatter(n)) {
          walk(n.children ?? [], depth + 1, null);
          continue;
        }
        if (type.like === "scene") {
          // A folder set as a scene: its title and text, then what it holds, inside the chapter it is in.
          cur ??= open({ title: "", depth: Math.max(0, depth - 1), scenes: [] });
          cur.scenes.push({ ...(ownText(n)[0] ?? { id: n.id, paragraphs: [], folder: true }), title: n.title, section: type.id });
          walk(n.children ?? [], depth + 1, cur);
          if (chapters[chapters.length - 1] !== cur) cur = null;
          continue;
        }
        const ch = open({ title: n.title, depth, scenes: ownText(n), section: type.id, level: type.like });
        walk(n.children ?? [], depth + 1, ch);
        // Scenes after a folder start a new, untitled block: the reading order stays right.
        cur = null;
      } else if (n.kind === "scene" && n.matter) {
        matter.push({ title: titledMatter(n.matter) ? n.title : "", depth: 0, scenes: [sceneOf(n)], matter: n.matter });
      } else if (n.kind === "scene" && type.like !== "scene") {
        // A text set as a chapter opens one; the scenes after it belong to it.
        cur = open({ title: n.title, depth, scenes: [sceneOf(n)], section: type.id, level: type.like });
      } else if (n.kind === "scene") {
        cur ??= open({ title: "", depth: Math.max(0, depth - 1), scenes: [] });
        cur.scenes.push({ ...sceneOf(n), section: type.id });
      }
    }
  };
  walk(nodes, 0, null);
  matter.sort((a, b) => matters.indexOf(a.matter) - matters.indexOf(b.matter));
  return [...matter.filter((c) => !isBack(c.matter)), ...chapters.filter((c) => c.title || c.scenes.length), ...matter.filter((c) => isBack(c.matter))];
}

export const allScenes = (src: ExportSource) => src.chapters.flatMap((c) => c.scenes);

/** A file name that works on every system. */
export const fileName = (title: string, ext: string) =>
  `${title.replace(/[\\/:*?"<>|]+/g, "").trim() || "nonpaper"}.${ext}`;

/** Saves the file: a save dialog in the desktop app, a download in the browser. Resolves false if cancelled. */
export async function download(blob: Blob, name: string): Promise<boolean> {
  if (isDesktop()) {
    const path = await save({ defaultPath: name });
    if (!path) return false;
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    return true;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
