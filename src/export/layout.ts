/**
 * How the writer wants the book laid out. Everything here is a choice of the writer: the
 * engines (PDF, DOCX) follow it exactly and never stretch it to make text fit.
 * Presets are only starting points; changing anything makes the layout "custom".
 */

import type { SectionType } from "../project/sections";
import type { Replacement } from "./source";

export type FontId = "literata" | "garamond" | "quattro" | "courier";
export const fontIds: FontId[] = ["literata", "garamond", "quattro", "courier"];
/** Names as Word and the browser know them. */
export const fontNames: Record<FontId, string> = {
  literata: "Literata",
  garamond: "EB Garamond",
  quattro: "iA Writer Quattro S",
  courier: "Courier Prime",
};
export const monospace = (f: FontId) => f === "courier";

export type PageNumbers = "none" | "top-right" | "top-outside" | "bottom-center" | "bottom-outside";
export type RunningHead = "none" | "manuscript" | "book";
export type ChapterStart = "page" | "recto" | "continue";

export interface PrintLayout {
  /** Page size in millimetres. */
  page: { width: number; height: number };
  /** Margins in millimetres; with `mirror`, inner/outer swap on left-hand pages, as in a bound book. */
  margins: { top: number; bottom: number; inner: number; outer: number };
  mirror: boolean;
  font: FontId;
  /** Body size and line pitch, in points. */
  size: number;
  leading: number;
  /**
   * A fixed grid of characters and lines (cartella: 60 × 30). Only with a monospace font:
   * the text block is then computed from it and the margins only centre it.
   */
  grid: { chars: number; lines: number } | null;
  align: "left" | "justify";
  hyphenate: boolean;
  /** First-line indent in ems; 0 means block paragraphs with a blank line between them. */
  indent: number;
  /** No indent on the first paragraph of a chapter or after a scene break, as in books. */
  flushFirst: boolean;
  /** Keep at least two lines of a paragraph together at page breaks. */
  widows: boolean;
  chapter: {
    start: ChapterStart;
    /** Where the title sits, as a fraction of the text block height. */
    drop: number;
    align: "center" | "left";
    uppercase: boolean;
    /** Title size relative to the body. */
    scale: number;
  };
  sceneBreak: string;
  runningHead: RunningHead;
  pageNumbers: PageNumbers;
  titlePage: boolean;
  /** Written after the last line ("END", "FINE"), or empty. */
  end: string;
  /** Choices added later: layouts saved before them have none. */
  /** A table of contents before the text. */
  toc?: boolean;
  /** Parts (folders that hold chapters) on a page of their own; unset, they start as chapters do. */
  partPage?: boolean;
  /** The title of every scene, above its text. */
  sceneTitles?: boolean;
  /** Fonts, sizes, colours and spacing from the writer's styles; unset, yes except in a typewriter manuscript. */
  textStyles?: boolean;
  /** Find and replace on the way out, for every prose format. Not part of a preset. */
  replacements?: Replacement[];
  /** The project's section types and how each is set, for every prose format. Not part of a preset. */
  sections?: SectionType[];
}

/** A preset in place of this layout: what belongs to the book and not to the model stays. */
export const withPreset = (l: PrintLayout, id: PresetId): PrintLayout => ({
  ...structuredClone(presets[id]),
  ...(l.replacements && { replacements: l.replacements }),
  ...(l.sections && { sections: l.sections }),
});

/** Whether the text keeps the writer's fonts, sizes, colours and spacing. A manuscript in Courier has rules of its own. */
export const keepsTextStyles = (l: PrintLayout) => l.textStyles ?? !monospace(l.font);
export const partOwnPage = (l: PrintLayout) => l.partPage ?? l.chapter.start !== "continue";

export type PresetId = "cartella" | "shunn" | "book-14x21" | "pocket" | "a5" | "reading";
export const presetIds: PresetId[] = ["cartella", "shunn", "book-14x21", "pocket", "a5", "reading"];

const book = (width: number, height: number, size: number, leading: number, m: PrintLayout["margins"]): PrintLayout => ({
  page: { width, height },
  margins: m,
  mirror: true,
  font: "garamond",
  size,
  leading,
  grid: null,
  align: "justify",
  hyphenate: true,
  indent: 1.2,
  flushFirst: true,
  widows: true,
  chapter: { start: "recto", drop: 0.28, align: "center", uppercase: false, scale: 1.6 },
  sceneBreak: "* * *",
  runningHead: "book",
  pageNumbers: "bottom-outside",
  titlePage: true,
  end: "",
});

export const presets: Record<PresetId, PrintLayout> = {
  // Cartella editoriale: 1800 characters a page, 30 lines × 60 characters, monospace, A4.
  cartella: {
    page: { width: 210, height: 297 },
    margins: { top: 25, bottom: 25, inner: 25, outer: 25 },
    mirror: false,
    font: "courier",
    size: 12,
    leading: 24,
    grid: { chars: 60, lines: 30 },
    align: "left",
    hyphenate: false,
    indent: 3, // 36 pt: five characters of Courier 12
    flushFirst: false,
    widows: false,
    chapter: { start: "page", drop: 0.25, align: "center", uppercase: false, scale: 1 },
    sceneBreak: "* * *",
    runningHead: "none",
    pageNumbers: "top-right",
    titlePage: true,
    end: "",
  },
  // Standard Manuscript Format (William Shunn, novel).
  shunn: {
    page: { width: 215.9, height: 279.4 },
    margins: { top: 25.4, bottom: 25.4, inner: 25.4, outer: 25.4 },
    mirror: false,
    font: "courier",
    size: 12,
    leading: 24,
    grid: null,
    align: "left",
    hyphenate: false,
    indent: 3,
    flushFirst: false,
    widows: false,
    chapter: { start: "page", drop: 1 / 3, align: "center", uppercase: false, scale: 1 },
    sceneBreak: "#",
    runningHead: "manuscript",
    pageNumbers: "none", // the number is part of the running head
    titlePage: true,
    end: "END",
  },
  "book-14x21": book(140, 210, 11, 14.5, { top: 18, bottom: 22, inner: 20, outer: 16 }),
  pocket: book(120, 190, 10, 13, { top: 15, bottom: 18, inner: 17, outer: 13 }),
  a5: book(148, 210, 11, 14.5, { top: 18, bottom: 22, inner: 20, outer: 16 }),
  reading: {
    page: { width: 210, height: 297 },
    margins: { top: 25, bottom: 25, inner: 30, outer: 30 },
    mirror: false,
    font: "literata",
    size: 11.5,
    leading: 17,
    grid: null,
    align: "justify",
    hyphenate: true,
    indent: 1.2,
    flushFirst: true,
    widows: true,
    chapter: { start: "page", drop: 0.22, align: "center", uppercase: false, scale: 1.3 },
    sceneBreak: "* * *",
    runningHead: "none",
    pageNumbers: "bottom-center",
    titlePage: true,
    end: "",
  },
};

export const pageSizes = [
  { id: "a4", width: 210, height: 297 },
  { id: "letter", width: 215.9, height: 279.4 },
  { id: "a5", width: 148, height: 210 },
  { id: "b-format", width: 129, height: 198 },
  { id: "14x21", width: 140, height: 210 },
  { id: "13x20", width: 130, height: 200 },
  { id: "pocket", width: 120, height: 190 },
  { id: "6x9", width: 152.4, height: 228.6 },
] as const;

/** Which preset a layout still matches, or null when the writer has changed it. */
export function presetOf(l: PrintLayout): PresetId | null {
  const { replacements: _, sections: _s, ...own } = l;
  return presetIds.find((id) => JSON.stringify(presets[id]) === JSON.stringify(own)) ?? null;
}

/* ---------- Ebook ---------- */

export interface EpubLayout {
  /** "reader" leaves the font to the reading app; otherwise the font is embedded. */
  font: FontId | "reader";
  align: "left" | "justify";
  hyphenate: boolean;
  paragraphs: "indent" | "spaced";
  flushFirst: boolean;
  lineHeight: number;
  chapter: { align: "center" | "left"; uppercase: boolean; scale: number };
  /** A large first letter at the start of each chapter. */
  dropCap: boolean;
  sceneBreak: string;
  sceneTitles?: boolean;
  /** Fonts, colours and relative sizes from the writer's styles; unset, yes. */
  textStyles?: boolean;
}

export const epubDefault: EpubLayout = {
  font: "reader",
  align: "justify",
  hyphenate: true,
  paragraphs: "indent",
  flushFirst: true,
  lineHeight: 1.5,
  chapter: { align: "center", uppercase: false, scale: 1.6 },
  dropCap: false,
  sceneBreak: "* * *",
};

/** Scene break marks the embedded fonts can all draw. */
export const sceneBreaks = ["* * *", "#", "~", "—", "·  ·  ·", ""] as const;

export const MM = 72 / 25.4;
