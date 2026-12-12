import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { isDesktop } from "../desktop/tauriFs";
import type { BinderNode } from "../data/sample";
import type { Element } from "../screenplay/elements";
import type { Shot } from "../storyboard/types";

/** What every export starts from: the manuscript in reading order, already parsed. */

export interface Run {
  text: string;
  italic?: boolean;
  bold?: boolean;
  /** Screenplay revision colour the text was written in (blue, pink…). */
  rev?: string;
}
export interface Paragraph {
  runs: Run[];
  /** Screenplay element, or undefined for prose. */
  el?: Element;
  /** Screenplay paragraph id, stable through edits. */
  pid?: string;
  /** A character cue speaking at the same time as the previous one (dual dialogue). */
  dual?: boolean;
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
  kind: "novel" | "screenplay";
  chapters: Chapter[];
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
        if (last && !!last.italic === italic && !!last.bold === bold && last.rev === rev) last.text += text;
        else runs.push({ text, ...(italic && { italic }), ...(bold && { bold }), ...(rev && { rev }) });
        return;
      }
      if (!(n instanceof HTMLElement)) return;
      const tag = n.tagName;
      for (const c of n.childNodes) walk(c, italic || tag === "EM" || tag === "I", bold || tag === "STRONG" || tag === "B", n.dataset.rev || rev);
    };
    for (const c of b.childNodes) walk(c, false, false, undefined);
    if (runs.length) {
      runs[0].text = runs[0].text.trimStart();
      runs[runs.length - 1].text = runs[runs.length - 1].text.trimEnd();
    }
    const data = (b as HTMLElement).dataset;
    const el = data.sp as Element | undefined;
    if (runs.some((r) => r.text) || el)
      out.push({ runs: runs.filter((r) => r.text), ...(el && { el }), ...(data.pid && { pid: data.pid }), ...(data.dual === "true" && { dual: true }) });
  }
  return out;
}

export const plain = (p: Paragraph) => p.runs.map((r) => r.text).join("");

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
