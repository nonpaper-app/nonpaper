import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { isDesktop } from "../desktop/tauriFs";
import type { BinderNode } from "../data/sample";
import type { Element } from "../screenplay/elements";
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
}
export interface Scene {
  id: string;
  title: string;
  paragraphs: Paragraph[];
}
export interface Chapter {
  /** Empty when scenes sit directly in the manuscript, outside any folder. */
  title: string;
  /** Folder depth: 0 = part or chapter at the top, 1 = chapter inside a part… */
  depth: number;
  scenes: Scene[];
}

export interface ExportSource {
  title: string;
  author: string;
  language: string;
  kind: "novel" | "screenplay" | "essay";
  chapters: Chapter[];
  /** Works cited, by Zotero key, and the headings for notes and bibliography in the book's language. */
  references?: Record<string, CitedWork>;
  noteLabels?: { notes: string; bibliography: string };
  /** Zotero keys cited in the manuscript, in order of first use. */
  cited?: string[];
  storyboards: Record<string, Shot[]>;
  words: number;
}

/** Inline formatting only: italics and bold survive, everything else becomes plain text. */
export function parseHtml(html: string): Paragraph[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const out: Paragraph[] = [];
  const blocks = doc.body.querySelectorAll("p, h1, h2, h3, h4, li, blockquote > p");
  for (const b of blocks) {
    if (b.tagName === "BLOCKQUOTE") continue;
    const runs: Run[] = [];
    const walk = (n: Node, italic: boolean, bold: boolean, rev: string | undefined) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const text = (n.textContent ?? "").replace(/\s+/g, " ");
        if (!text) return;
        const last = runs[runs.length - 1];
        if (last && last.note === undefined && !!last.italic === italic && !!last.bold === bold && last.rev === rev) last.text += text;
        else runs.push({ text, ...(italic && { italic }), ...(bold && { bold }), ...(rev && { rev }) });
        return;
      }
      if (!(n instanceof HTMLElement)) return;
      const tag = n.tagName;
      if (tag === "SUP" && n.hasAttribute("data-note")) {
        runs.push({ text: "", note: n.getAttribute("data-note") ?? "" });
        return;
      }
      for (const c of n.childNodes) walk(c, italic || tag === "EM" || tag === "I", bold || tag === "STRONG" || tag === "B", n.dataset.rev || rev);
    };
    for (const c of b.childNodes) walk(c, false, false, undefined);
    if (runs.length) {
      runs[0].text = runs[0].text.trimStart();
      runs[runs.length - 1].text = runs[runs.length - 1].text.trimEnd();
    }
    const data = (b as HTMLElement).dataset;
    const el = data.sp as Element | undefined;
    if (runs.some((r) => r.text || r.note !== undefined) || el)
      out.push({ runs: runs.filter((r) => r.text || r.note !== undefined), ...(el && { el }), ...(data.pid && { pid: data.pid }), ...(data.dual === "true" && { dual: true }) });
  }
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
    chapters.push({ title: label.bibliography, depth: 0, scenes: [{ id: "bibliography", title: label.bibliography, paragraphs: bib.map((b) => ({ runs: [{ text: b }] })) }] });
  return { ...src, chapters };
}

/** Folders become chapters (nested folders keep their depth); scenes are the text inside them. */
export function chaptersOf(nodes: BinderNode[], docs: Record<string, string>): Chapter[] {
  const chapters: Chapter[] = [];
  const walk = (list: BinderNode[], depth: number, current: Chapter | null) => {
    let cur = current;
    for (const n of list) {
      if (n.kind === "folder") {
        const ch: Chapter = { title: n.title, depth, scenes: [] };
        chapters.push(ch);
        walk(n.children ?? [], depth + 1, ch);
        // Scenes after a folder start a new, untitled block: the reading order stays right.
        cur = null;
      } else if (n.kind === "scene") {
        if (!cur) chapters.push((cur = { title: "", depth: Math.max(0, depth - 1), scenes: [] }));
        cur.scenes.push({ id: n.id, title: n.title, paragraphs: parseHtml(docs[n.id] ?? "") });
      }
    }
  };
  walk(nodes, 0, null);
  return chapters.filter((c) => c.title || c.scenes.length);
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
