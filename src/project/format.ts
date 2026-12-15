import type { OwnScript } from "../screenplay/own";
import type { HouseStyle } from "../text/houseStyle";
import type { DayWords, Goals } from "./goals";
import TurndownService from "turndown";
import type { TypeStyle } from "../editor/styles";
import { marked } from "marked";
import type { BinderNode, ConceptMap, Postit, Section } from "../data/sample";
import type { PdfHighlight } from "../components/PdfView";
import { applyScriptMarks, fountainToHtml, htmlToFountain, scriptMarks } from "../screenplay/fountain";
import type { Shot } from "../storyboard/types";
import { asHandle, isDesktop, pathOf, pickDesktopFolder, pickDesktopProject } from "../desktop/tauriFs";
import type { EpubLayout, PrintLayout } from "../export/layout";
import { emptyTimeline, type Timeline } from "../timeline/types";
import type { AiEvent } from "../ai/log";
import type { CoverDesign } from "../cover/design";
import type { Production } from "../screenplay/production";
import type { ScriptFormat, ScriptTone } from "../screenplay/formats";
import type { MapArea } from "../maps/area";
import type { PublishInfo } from "../publish/package";

/**
 * The `.non` project format: a folder that stays readable without Nonpaper.
 *
 *   My novel.non/
 *     project.json                    binder tree, statuses, project settings
 *     manuscript/01-part-one/01-the-pier.md   (.fountain in a screenplay)
 *     manuscript/…/01-the-pier.storyboard.json   the shots of that scene (sketches as vector strokes)
 *     script.fountain                 a screenplay as one file, rebuilt on every save
 *     research/ characters/ places/   Markdown with a small front matter
 *     notebook.json  boards.json      notebook pages and sticky notes
 *     timeline.json                   plotlines and "what if" branches (scene dates and plotlines are in project.json)
 *     versions.json                   saved versions of scenes (Markdown), to compare and restore
 *     ai-log.json                     every AI proposal and what the writer did with it
 *     submissions.json                where the manuscript was sent and what they answered
 *     maps/<slug>.json                concept maps
 *     atlas/places.pmtiles            the offline map of the places (settings.mapArea describes it)
 *     drawings/<slug>.excalidraw      drawings (opens in excalidraw.com too)
 *     media/<slug>.<ext>              photos, PDFs and videos (a video on the web is only a link in project.json)
 *     media/<slug>.highlights.json    PDF highlights, next to their PDF
 *     media/storyboard/<shot>.<ext>   storyboard photos, referenced by path from the .storyboard.json
 *     media/cover/art.<ext>           the cover picture, referenced by path from project.json (settings.cover)
 *     media/inline/<hash>.<ext>       pictures inside the text, referenced from the Markdown with a relative path
 *     media/voice/<note>.<ext>        voice notes on the boards, referenced by path from boards.json
 */

export const FORMAT = "nonpaper";
export const FORMAT_VERSION = 1;

export interface ProjectSettings {
  storyYear: number;
  dailyGoal: number;
  manuscriptLanguage: "it" | "en";
  dictionary: string;
  /** The writer's pet words, one per line, for the repetition check. */
  tics?: string;
  /** Whether the advisor may read sheets, places and timeline. */
  advisorReadsProject?: boolean;
  /** The manuscript is "in the drawer" until this date (ISO): rest before rereading it. */
  drawer?: { since: string; until: string };
  /** How the writer laid out the book for print and for ebook (export). */
  printLayout?: PrintLayout;
  epubLayout?: EpubLayout;
  /** The cover: typography, colours, back text, print platform; its picture is in media/cover/. */
  cover?: CoverDesign;
  /** Store details for publishing: description, keywords, categories, ISBN. */
  publish?: PublishInfo;
  /** Screenplay production draft: revisions in colour, locked pages and scene numbers. */
  production?: Production;
  /** What kind of script a "screenplay" project is (absent: film), and a monologue's tone. */
  scriptFormat?: ScriptFormat;
  scriptTone?: ScriptTone;
  /** The writer's own script formats, and the one in use; scriptFormat is then the one it starts from (see screenplay/own.ts). */
  ownScripts?: OwnScript[];
  ownScript?: string;
  /** Works cited in notes and in the text (essays), by Zotero key: the bibliography is made from these. */
  references?: Record<string, CitedWork>;
  /** The area of the story's places taken for offline maps; its tiles are in atlas/places.pmtiles. */
  mapArea?: MapArea;
  /** Typographic styles of the text (see src/editor/styles.ts). */
  styles?: TypeStyle[];
  /** The project's own statuses; absent: "todo", "draft", "revision", "final". */
  statuses?: { id: string; name: string; color: string }[];
  /** Targets for the manuscript, and the words of each day. */
  goals?: Goals;
  /** The house style of the publication the text is for (see text/houseStyle.ts). */
  house?: HouseStyle;
  history?: DayWords[];
  /** Columns shown in the outline. */
  outline?: string[];
  /** The writer's own fields for the items (see project/lists.tsx). */
  fields?: { id: string; name: string; type: "text" | "date" | "check" }[];
  /** Labels for binder items: a name and a colour ("#rrggbb"). */
  labels?: { id: string; name: string; color: string }[];
  /** Keywords for binder items: a name and a colour ("#rrggbb"). */
  keywords?: { id: string; name: string; color: string }[];
}

export interface CitedWork {
  title: string;
  /** The citation and the bibliography entry, as Zotero formatted them in the chosen style. */
  citation: string;
  bib: string;
}

export type ProjectKind = "novel" | "screenplay" | "essay";

/** A version of a scene, saved by the writer (or before a restore) to compare and go back. */
export interface SceneVersion {
  id: string;
  at: string;
  label?: string;
  html: string;
}

export type SubmissionStatus = "waiting" | "requested" | "rejected" | "accepted" | "silent" | "withdrawn";

/** One sending of the manuscript to a publisher, agent or competition. */
export interface Submission {
  id: string;
  to: string;
  kind: "publisher" | "agent" | "competition" | "other";
  /** What was sent: full manuscript, first chapters, synopsis… free text. */
  what: string;
  sent: string;
  status: SubmissionStatus;
  answered?: string;
  notes?: string;
}

export interface ProjectData {
  title: string;
  kind: ProjectKind;
  settings: ProjectSettings;
  sections: Section[];
  /** HTML of every text document, by node id. */
  docs: Record<string, string>;
  notes: Record<string, string>;
  postits: Record<string, Postit[]>;
  drawings: Record<string, readonly unknown[]>;
  conceptMaps: Record<string, ConceptMap>;
  highlights: Record<string, PdfHighlight[]>;
  /** Shots by scene id (screenplays only). */
  storyboards: Record<string, Shot[]>;
  /** Photos and PDFs, by node id. */
  media: Record<string, Blob>;
  /** Plotlines and "what if" branches. */
  timeline: Timeline;
  /** Saved versions, by scene id, oldest first. */
  versions: Record<string, SceneVersion[]>;
  aiLog: AiEvent[];
  submissions: Submission[];
  /** The map of the story's places for offline use (PMTiles), described by settings.mapArea. */
  atlasTiles?: Blob;
}

/** What project.json stores for each node: content lives in its own file. */
type StoredNode = Omit<BinderNode, "src" | "children"> & { file?: string; children?: StoredNode[] };

interface ProjectJson {
  format: typeof FORMAT;
  version: number;
  title: string;
  kind?: ProjectKind;
  settings: ProjectSettings;
  sections: { id: Section["id"]; nodes: StoredNode[] }[];
}

/** The offline map of the story's places (see src/maps/area.ts). */
export const ATLAS_TILES = "atlas/places.pmtiles";

const TEXT_KINDS = new Set(["scene", "note", "character", "place"]);

/* ---------- Markdown ---------- */

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const isFootnote = (n: Node) => n.nodeName === "SUP" && (n as HTMLElement).hasAttribute("data-note");
// Footnotes as Pandoc inline notes, ^[text]; a citation keeps its Zotero key, which Markdown has no place for.
function footnoteMd(el: HTMLElement) {
  const note = el.getAttribute("data-note") ?? "";
  const cite = el.getAttribute("data-cite");
  return cite || /[[\]\n]/.test(note) ? `<sup data-note="${attr(note)}"${cite ? ` data-cite="${attr(cite)}"` : ""}></sup>` : `^[${note}]`;
}
const turndown = new TurndownService({
  headingStyle: "atx",
  emDelimiter: "*",
  hr: "* * *",
  bulletListMarker: "-",
  // A footnote has no content, and Turndown drops empty elements unless told otherwise.
  blankReplacement: (_c, n) =>
    isFootnote(n)
      ? footnoteMd(n as HTMLElement)
      : // An empty paragraph says something only when it starts a page.
        n.nodeName === "P" && /break-before/.test((n as HTMLElement).getAttribute("style") ?? "")
        ? `\n\n<p style="${attr((n as HTMLElement).getAttribute("style")!)}"></p>\n\n`
        : (n as { isBlock?: boolean }).isBlock
          ? "\n\n"
          : "",
});
// Rules added later win. Proofreading marks are not part of the text: keep only their content.
turndown.addRule("proof", { filter: (n) => n.nodeName === "SPAN", replacement: (content) => content });
turndown.addRule("footnote", { filter: isFootnote, replacement: (_c, n) => footnoteMd(n as HTMLElement) });
turndown.addRule("citation", {
  filter: (n) => n.nodeName === "SPAN" && (n as HTMLElement).hasAttribute("data-cite"),
  replacement: (content, n) => `<span data-cite="${attr((n as HTMLElement).getAttribute("data-cite") ?? "")}">${content}</span>`,
});

// Lists as people write them by hand: "- item", "1. item", without Turndown's wide indent and blank lines.
turndown.addRule("listItem", {
  filter: "li",
  replacement: (content, n) => {
    const parent = n.parentNode as HTMLElement;
    const index = Array.prototype.indexOf.call(parent.children, n);
    const prefix = parent.nodeName === "OL" ? `${Number(parent.getAttribute("start") ?? 1) + index}. ` : "- ";
    const body = content.replace(/^\n+/, "").replace(/\s+$/, "").replace(/\n/g, `\n${" ".repeat(prefix.length)}`);
    return `${prefix}${body}${n.nextSibling ? "\n" : ""}`;
  },
});
// Highlights stay as <mark>, like underline, with their colour.
const attrsOf = (el: HTMLElement, names: string[]) =>
  names.map((n) => (el.hasAttribute(n) ? ` ${n}="${attr(el.getAttribute(n) ?? "")}"` : "")).join("");
turndown.addRule("highlight", {
  filter: ["mark"],
  replacement: (content, n) => (content.trim() ? `<mark${attrsOf(n as HTMLElement, ["data-color", "style"])}>${content}</mark>` : content),
});
// A paragraph or heading with a style of the writer's, an alignment or spacing has no Markdown:
// it stays as an HTML block, its inside as HTML (without proofreading marks, which are not text).
const keptAttrs = ["data-style", "data-tabs", "style"];
/** The element inside a new parent, so that `innerWithoutProofs` gives its whole HTML. */
const wrap = (el: HTMLElement) => {
  const box = el.ownerDocument.createElement("div");
  box.append(el.cloneNode(true));
  return box;
};
function innerWithoutProofs(el: HTMLElement) {
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll("span[data-proof-id]").forEach((s) => s.replaceWith(...Array.from(s.childNodes)));
  return c.innerHTML;
}
turndown.addRule("styledBlock", {
  filter: (n) => /^(P|H[1-6])$/.test(n.nodeName) && keptAttrs.some((a) => (n as HTMLElement).hasAttribute(a)),
  replacement: (_c, n) => {
    const el = n as HTMLElement;
    const tag = el.nodeName.toLowerCase();
    return `\n\n<${tag}${attrsOf(el, keptAttrs)}>${innerWithoutProofs(el)}</${tag}>\n\n`;
  },
});
// A list with a marker other than the plain bullet or number has no Markdown: it stays as HTML on one line.
turndown.addRule("markedList", {
  filter: (n) =>
    (n.nodeName === "UL" && (n as HTMLElement).hasAttribute("data-marker")) ||
    (n.nodeName === "OL" && ((n as HTMLElement).hasAttribute("type") || (n as HTMLElement).hasAttribute("data-suffix"))),
  replacement: (_c, n) => `\n\n${innerWithoutProofs(wrap(n as HTMLElement)).replace(/\s*\n\s*/g, " ")}\n\n`,
});
// Tables stay as HTML on one line: Markdown tables cannot hold several paragraphs or notes in a cell.
turndown.addRule("table", {
  filter: ["table"],
  replacement: (_c, n) => `\n\n${(n as HTMLElement).outerHTML.replace(/<colgroup>.*?<\/colgroup>/s, "").replace(/\s*\n\s*/g, " ")}\n\n`,
});
// Strikethrough as GFM ~~text~~; underline has no Markdown, so it stays as <u> (marked and Pandoc keep inline HTML).
turndown.addRule("strike", { filter: (n) => ["S", "DEL", "STRIKE"].includes(n.nodeName), replacement: (content) => (content.trim() ? `~~${content}~~` : content) });
turndown.addRule("underline", { filter: ["u"], replacement: (content) => (content.trim() ? `<u>${content}</u>` : content) });
// Font, size, colour and character styles on words stay as a <span>, superscript and subscript as themselves.
turndown.addRule("styledSpan", {
  filter: (n) => n.nodeName === "SPAN" && ((n as HTMLElement).hasAttribute("data-cstyle") || ((n as HTMLElement).getAttribute("style") ?? "") !== ""),
  replacement: (content, n) => (content.trim() ? `<span${attrsOf(n as HTMLElement, ["data-cstyle", "style"])}>${content}</span>` : content),
});
// Prose written during a revision keeps its colour (scripts keep theirs beside the .fountain file).
turndown.addRule("revision", {
  filter: (n) => n.nodeName === "SPAN" && (n as HTMLElement).hasAttribute("data-rev"),
  replacement: (content, n) => (content.trim() ? `<span${attrsOf(n as HTMLElement, ["data-rev"])}>${content}</span>` : content),
});
// A tab has no Markdown and spaces are gathered: it goes through as a visible sign, and is written as an entity.
const TAB = /<span data-tab="">[^<]*<\/span>/g;
const TAB_SIGN = '<span data-tab="">\u21e5</span>';
turndown.addRule("tab", { filter: (n) => n.nodeName === "SPAN" && (n as HTMLElement).hasAttribute("data-tab"), replacement: () => TAB_SIGN });
// Comments and annotations are the writer's own remarks: they stay as their <span>, with what they say.
turndown.addRule("remarks", {
  filter: (n) => n.nodeName === "SPAN" && ((n as HTMLElement).hasAttribute("data-comment") || (n as HTMLElement).hasAttribute("data-annotation")),
  replacement: (content, n) => {
    const el = n as HTMLElement;
    return content ? `<span${attrsOf(el, ["data-comment", "data-comment-text", "data-annotation", "data-color"])}>${content}</span>` : content;
  },
});
turndown.addRule("supSub", {
  filter: (n) => (n.nodeName === "SUP" || n.nodeName === "SUB") && !isFootnote(n),
  replacement: (content, n) => (content.trim() ? `<${n.nodeName.toLowerCase()}>${content}</${n.nodeName.toLowerCase()}>` : content),
});

export const htmlToMarkdown = (html: string) =>
  turndown.turndown(html.replace(TAB, TAB_SIGN)).trim().replace(TAB, '<span data-tab="">&#9;</span>') + "\n";
/** ^[text] (Pandoc inline notes) back to footnotes; notes do not nest. */
const inlineNotes = (md: string) => md.replace(/\^\[([^\[\]\n]*)\]/g, (_m, note: string) => `<sup data-note="${attr(note)}"></sup>`);
export const markdownToHtml = (md: string) => marked.parse(inlineNotes(md), { async: false, gfm: true, breaks: false }) as string;

function frontMatter(node: BinderNode) {
  const lines = [`title: ${JSON.stringify(node.title)}`];
  if (node.status) lines.push(`status: ${node.status}`);
  if (node.synopsis) lines.push(`synopsis: ${JSON.stringify(node.synopsis)}`);
  if (node.when) lines.push(`when: ${node.when}`);
  return `---\n${lines.join("\n")}\n---\n\n`;
}

function stripFrontMatter(md: string) {
  // Files edited in other apps may have Windows line endings.
  // The closing --- may also be the very end of the file, when another editor drops the last line break.
  return md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:(?:\r?\n)+|$)/, "");
}

/* ---------- Paths ---------- */

export function slug(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "untitled"
  );
}

const pad = (i: number) => String(i + 1).padStart(2, "0");

const AUDIO_TYPES: Record<string, string> = { webm: "audio/webm", ogg: "audio/ogg", m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav" };
const extFor = (mime?: string) => {
  const base = mime?.split(";")[0];
  const audio = Object.entries(AUDIO_TYPES).find(([, t]) => t === base)?.[0];
  if (audio) return audio;
  if (base === "audio/x-m4a" || base === "audio/aac") return "m4a";
  if (base === "video/quicktime") return "mov";
  if (base?.startsWith("video/")) return base.slice(6).replace(/^x-/, "").replace(/[^a-z0-9]/g, "") || "video";
  if (base?.startsWith("audio/")) return base.slice(6).replace(/^x-/, "").replace(/[^a-z0-9]/g, "") || "audio";
  return base === "application/pdf" ? "pdf" : base?.startsWith("image/") ? base.slice(6).replace("jpeg", "jpg").replace("svg+xml", "svg") : "bin";
};
const VOICE = "media/voice";

function dataUrlToBlob(url: string): Blob {
  const [head, body] = url.split(",", 2);
  const type = /^data:([^;,]+)/.exec(head)?.[1] ?? "application/octet-stream";
  const bin = head.includes(";base64") ? atob(body) : decodeURIComponent(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** A short name from the content, so the same picture is one file however often it is used. */
function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0") + s.length.toString(36);
}
const INLINE = "media/inline";
const imgSrcs = (html: string) => [...new Set([...html.matchAll(/<img\b[^>]*?\bsrc="([^"]+)"/g)].map((m) => m[1]))];

/** Pictures in the text: data: URLs in the editor, files in media/inline/ on disk, linked relative to the text file. */
async function storeInlineImages(root: FileSystemDirectoryHandle, html: string, file: string, state: SaveState, written: Set<string>) {
  const up = "../".repeat(file.split("/").length - 1);
  for (const url of imgSrcs(html)) {
    if (!url.startsWith("data:")) continue;
    const blob = dataUrlToBlob(url);
    const path = `${INLINE}/${fnv(url)}.${extFor(blob.type)}`;
    if (state.mediaOnDisk.get(`inline:${path}`) !== path) {
      await writeFile(root, path, blob);
      state.mediaOnDisk.set(`inline:${path}`, path);
    }
    written.add(path);
    html = html.split(`src="${url}"`).join(`src="${up}${path}"`);
  }
  return html;
}

async function loadInlineImages(root: FileSystemDirectoryHandle, html: string, file: string, state: SaveState) {
  for (const src of imgSrcs(html)) {
    if (/^(data:|blob:|https?:)/.test(src)) continue;
    const parts = file.split("/").slice(0, -1);
    for (const seg of src.split("/")) {
      if (seg === "..") parts.pop();
      else if (seg && seg !== ".") parts.push(seg);
    }
    const path = parts.join("/");
    const f = await readFile(root, path);
    if (!f) continue;
    const ext = path.split(".").pop() ?? "";
    const typed = f.type ? f : new Blob([f], { type: ext === "svg" ? "image/svg+xml" : `image/${ext.replace("jpg", "jpeg")}` });
    state.written.add(path);
    state.mediaOnDisk.set(`inline:${path}`, path);
    html = html.split(`src="${src}"`).join(`src="${await blobToDataUrl(typed)}"`);
  }
  return html;
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

/** Whether a document holds anything: words, a picture, a table. */
export const hasWords = (html?: string) => !!html && (/<(img|table|hr)\b/.test(html) || !!html.replace(/<[^>]*>/g, "").trim());

/** Gives every node a human-readable path, following the binder order. */
function assignFiles(nodes: BinderNode[], dir: string, sectionId: Section["id"], kind: ProjectKind, docs: Record<string, string>): { stored: StoredNode[]; files: Map<string, BinderNode> } {
  const files = new Map<string, BinderNode>();
  const walk = (list: BinderNode[], base: string): StoredNode[] =>
    list.map((n, i) => {
      const name = `${pad(i)}-${slug(n.title)}`;
      const { src: _src, children, ...meta } = n;
      void _src;
      if (n.kind === "folder") {
        // A folder's own text comes before what it holds: 00, its children start at 01.
        const own = hasWords(docs[n.id]) ? `${base}/${name}/00-text.md` : undefined;
        if (own) files.set(own, n);
        return { ...meta, ...(own && { file: own }), children: walk(children ?? [], `${base}/${name}`) };
      }
      let file: string | undefined;
      if (TEXT_KINDS.has(n.kind))
        file = `${base}/${name}.${kind === "screenplay" && n.kind === "scene" ? "fountain" : "md"}`;
      else if (n.kind === "map") file = `maps/${name}.json`;
      else if (n.kind === "drawing") file = `drawings/${name}.excalidraw`;
      else if (n.kind === "media" && !n.url && !n.outside) file = `media/${name}.${extFor(n.mime)}`;
      if (file) files.set(file, n);
      return { ...meta, file };
    });
  return { stored: walk(nodes, sectionId === "maps" || sectionId === "drawings" ? "" : dir), files };
}

/* ---------- File system helpers (File System Access API, also OPFS) ---------- */

async function dirAt(root: FileSystemDirectoryHandle, path: string[], create: boolean) {
  let d = root;
  for (const part of path) d = await d.getDirectoryHandle(part, { create });
  return d;
}

async function writeFile(root: FileSystemDirectoryHandle, path: string, data: string | Blob) {
  const parts = path.split("/").filter(Boolean);
  const name = parts.pop()!;
  const dir = await dirAt(root, parts, true);
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(data);
  await w.close();
}

async function readFile(root: FileSystemDirectoryHandle, path: string): Promise<File | null> {
  try {
    const parts = path.split("/").filter(Boolean);
    const name = parts.pop()!;
    const dir = await dirAt(root, parts, false);
    return await (await dir.getFileHandle(name)).getFile();
  } catch {
    return null;
  }
}

async function removeFile(root: FileSystemDirectoryHandle, path: string) {
  const parts = path.split("/").filter(Boolean);
  const name = parts.pop()!;
  try {
    await (await dirAt(root, parts, false)).removeEntry(name);
  } catch {
    /* already gone */
  }
  // Then the folders left empty (a renamed or deleted chapter), innermost first.
  // A folder that still holds something refuses to go: that is where we stop.
  // One that is already gone (deleted outside the app) is skipped, and its parent still checked.
  while (parts.length) {
    const dir = parts.pop()!;
    try {
      const parent = await dirAt(root, parts, false);
      await dropFinderLeftovers(await parent.getDirectoryHandle(dir));
      await parent.removeEntry(dir);
    } catch (e) {
      if ((e as DOMException)?.name !== "NotFoundError") break;
    }
  }
}

/** Finder writes .DS_Store into any folder it shows: in a folder with nothing else, it must not keep the folder alive. */
async function dropFinderLeftovers(dir: FileSystemDirectoryHandle) {
  const names: string[] = [];
  for await (const n of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(n);
  if (names.length === 1 && names[0] === ".DS_Store") await dir.removeEntry(".DS_Store");
}

/* ---------- Save ---------- */

export interface SaveState {
  /** Files written by the previous save: used to remove the ones that no longer exist (renamed or deleted). */
  written: Set<string>;
  /** Media already on disk, by node id (photos and PDFs never change, no need to rewrite them). */
  mediaOnDisk: Map<string, string>;
  /**
   * Each text file as Nonpaper last wrote or read it. A file that has not changed is not written again
   * (less traffic for iCloud, Dropbox, Syncthing); one that changed on disk meanwhile was changed by
   * another device, and is not overwritten without keeping it.
   */
  known: Map<string, string>;
}

export const newSaveState = (): SaveState => ({ written: new Set(), mediaOnDisk: new Map(), known: new Map() });

/** A file changed by another device while this one changed it too. */
export interface Conflict {
  path: string;
  /** What the other device wrote. */
  theirs: string;
  /** The binder item whose text it is, if it is one. */
  nodeId?: string;
  /** Where their file was kept, when it is not an item's text. */
  keptAs?: string;
}

/** Files rebuilt from the others on every save: never a conflict. */
const DERIVED = new Set(["script.fountain"]);

export async function saveProject(root: FileSystemDirectoryHandle, p: ProjectData, state: SaveState): Promise<{ conflicts: Conflict[] }> {
  const written = new Set<string>();
  const conflicts: Conflict[] = [];
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const put = async (path: string, text: string, nodeId?: string) => {
    const before = state.known.get(path);
    if (before === text) return;
    if (before !== undefined && !DERIVED.has(path)) {
      const disk = await (await readFile(root, path))?.text();
      if (disk !== undefined && disk !== before && disk !== text) {
        // Changed here and on another device: ours is written, theirs is kept.
        if (nodeId) conflicts.push({ path, theirs: disk, nodeId });
        else {
          const keptAs = `conflicts/${stamp}-${path.replace(/\//g, "_")}`;
          await writeFile(root, keptAs, disk);
          conflicts.push({ path, theirs: disk, keptAs });
        }
      }
    }
    await writeFile(root, path, text);
    state.known.set(path, text);
  };
  const sections: ProjectJson["sections"] = [];

  for (const s of p.sections) {
    const { stored, files } = assignFiles(s.nodes, s.id, s.id, p.kind, p.docs);
    sections.push({ id: s.id, nodes: stored });
    for (const [path, node] of files) {
      if (path.endsWith(".fountain")) {
        await put(path, htmlToFountain(p.docs[node.id] ?? "", p.settings.scriptFormat), node.id);
        // Paragraph ids and revision colours, which Fountain has no place for.
        const marks = scriptMarks(p.docs[node.id] ?? "");
        if (marks) {
          const marksPath = path.replace(/\.fountain$/, ".marks.json");
          await put(marksPath, JSON.stringify(marks, null, 1));
          written.add(marksPath);
        }
        const shots = p.storyboards[node.id];
        if (shots?.length) {
          const sbPath = path.replace(/\.fountain$/, ".storyboard.json");
          const stored: Shot[] = [];
          for (const shot of shots) {
            if (!shot.photo?.startsWith("data:")) {
              stored.push(shot);
              continue;
            }
            // Photos are real image files in media/storyboard/, the JSON keeps only the path.
            const blob = dataUrlToBlob(shot.photo);
            const photoPath = `media/storyboard/${shot.id}.${extFor(blob.type)}`;
            const mark = `${shot.photo.length}:${shot.photo.slice(-48)}`;
            if (state.mediaOnDisk.get(`${shot.id}:${photoPath}`) !== mark) {
              await writeFile(root, photoPath, blob);
              state.mediaOnDisk.set(`${shot.id}:${photoPath}`, mark);
            }
            written.add(photoPath);
            stored.push({ ...shot, photo: photoPath });
          }
          await put(sbPath, JSON.stringify({ shots: stored }, null, 1));
          written.add(sbPath);
        }
      } else if (TEXT_KINDS.has(node.kind) || node.kind === "folder") {
        const html = await storeInlineImages(root, p.docs[node.id] ?? "", path, state, written);
        await put(path, frontMatter(node) + htmlToMarkdown(html), node.id);
      } else if (node.kind === "map") {
        await put(path, JSON.stringify(p.conceptMaps[node.id] ?? { nodes: [], edges: [] }, null, 2));
      } else if (node.kind === "drawing") {
        const elements = p.drawings[node.id];
        if (!elements) continue; // never opened: nothing to save yet
        await put(path, JSON.stringify({ type: "excalidraw", version: 2, source: "nonpaper", elements, appState: {}, files: {} }, null, 2));
      } else if (node.kind === "media") {
        const blob = p.media[node.id];
        if (blob && state.mediaOnDisk.get(node.id) !== path) {
          await writeFile(root, path, blob);
          state.mediaOnDisk.set(node.id, path);
        }
        const hl = p.highlights[node.id];
        if (hl?.length) {
          const hlPath = path.replace(/\.[^.]+$/, ".highlights.json");
          await put(hlPath, JSON.stringify(hl, null, 2));
          written.add(hlPath);
        }
      }
      written.add(path);
    }
  }

  if (p.kind === "screenplay") {
    // The whole script in one Fountain file, with a title page: opens in Highland, Slugline, Fade In, Final Draft…
    const scenes: BinderNode[] = [];
    const walk = (list: BinderNode[]) => list.forEach((n) => (n.kind === "scene" ? scenes.push(n) : walk(n.children ?? [])));
    walk(p.sections.find((s) => s.id === "manuscript")?.nodes ?? []);
    const body = scenes.map((n) => htmlToFountain(p.docs[n.id] ?? "", p.settings.scriptFormat)).join("\n");
    await put("script.fountain", `Title: ${p.title}\n\n${body}`);
    written.add("script.fountain");
  }

  // The cover picture is a real image file; project.json keeps only its path.
  let settings = p.settings;
  const art = p.settings.cover?.art;
  if (art?.src.startsWith("data:")) {
    const blob = dataUrlToBlob(art.src);
    const artPath = `media/cover/art.${extFor(blob.type)}`;
    const mark = `${art.src.length}:${art.src.slice(-48)}`;
    if (state.mediaOnDisk.get(`cover:${artPath}`) !== mark) {
      await writeFile(root, artPath, blob);
      state.mediaOnDisk.set(`cover:${artPath}`, mark);
    }
    written.add(artPath);
    settings = { ...settings, cover: { ...settings.cover!, art: { ...art, src: artPath } } };
  }

  // The offline map of the places: written once per download, like photos.
  if (p.atlasTiles && p.settings.mapArea) {
    const mark = p.settings.mapArea.at;
    if (state.mediaOnDisk.get(`atlas:${ATLAS_TILES}`) !== mark) {
      await writeFile(root, ATLAS_TILES, p.atlasTiles);
      state.mediaOnDisk.set(`atlas:${ATLAS_TILES}`, mark);
    }
    written.add(ATLAS_TILES);
  } else if (settings.mapArea) settings = { ...settings, mapArea: undefined };

  const json: ProjectJson = { format: FORMAT, version: FORMAT_VERSION, title: p.title, kind: p.kind, settings, sections };
  await put("project.json", JSON.stringify(json, null, 2) + "\n");
  await put("notebook.json", JSON.stringify(p.notes, null, 2) + "\n");
  // Voice notes on the boards are audio files in media/voice/, boards.json keeps only the path.
  const boards: Record<string, Postit[]> = {};
  for (const [folder, list] of Object.entries(p.postits)) {
    boards[folder] = [];
    for (const note of list) {
      if (!note.audio?.startsWith("data:")) {
        boards[folder].push(note);
        continue;
      }
      const blob = dataUrlToBlob(note.audio);
      const audioPath = `${VOICE}/${note.id}.${extFor(blob.type)}`;
      const mark = `${note.audio.length}:${note.audio.slice(-48)}`;
      if (state.mediaOnDisk.get(`voice:${audioPath}`) !== mark) {
        await writeFile(root, audioPath, blob);
        state.mediaOnDisk.set(`voice:${audioPath}`, mark);
      }
      written.add(audioPath);
      boards[folder].push({ ...note, audio: audioPath });
    }
  }
  await put("boards.json", JSON.stringify(boards, null, 2) + "\n");
  await put("timeline.json", JSON.stringify(p.timeline, null, 2) + "\n");
  // Versions are kept as Markdown, like the scenes themselves: readable without Nonpaper.
  const versions = Object.fromEntries(
    Object.entries(p.versions)
      .filter(([, list]) => list.length)
      .map(([id, list]) => [id, list.map(({ html, ...v }) => ({ ...v, markdown: htmlToMarkdown(html) }))]),
  );
  await put("versions.json", JSON.stringify(versions, null, 2) + "\n");
  await put("ai-log.json", JSON.stringify(p.aiLog, null, 2) + "\n");
  await put("submissions.json", JSON.stringify(p.submissions, null, 2) + "\n");

  // Remove files that belonged to renamed, moved or deleted items.
  for (const old of state.written) {
    if (written.has(old)) continue;
    await removeFile(root, old);
    // The media is no longer on disk: an undo that brings it back must write it again.
    for (const [key, value] of state.mediaOnDisk) if (value === old || key.endsWith(`:${old}`)) state.mediaOnDisk.delete(key);
    state.known.delete(old);
  }
  state.written = written;
  return { conflicts };
}

/* ---------- Other devices ---------- */

/**
 * Files another device changed since this one last wrote or read them (a shared folder: iCloud, Dropbox,
 * Syncthing). Rebuilt files do not count. A file that disappeared counts as changed.
 */
export async function externalChanges(root: FileSystemDirectoryHandle, state: SaveState): Promise<string[]> {
  const changed: string[] = [];
  for (const [path, known] of state.known) {
    if (DERIVED.has(path)) continue;
    const disk = await (await readFile(root, path))?.text();
    if (disk !== known) changed.push(path);
  }
  return changed;
}

/** The text of a conflicting file, as the editor shows it. */
export const conflictHtml = (c: Conflict, script?: ScriptFormat) =>
  c.path.endsWith(".fountain") ? fountainToHtml(c.theirs, script) : markdownToHtml(stripFrontMatter(c.theirs));

/** A device with the project open: each one writes only its own file, so shared folders never clash over it. */
export interface Presence {
  id: string;
  name: string;
  /** ISO time of its last sign of life. */
  seen: string;
}

/** Seen within this long: still open there. */
export const PRESENCE_FRESH_MS = 90_000;

export async function announce(root: FileSystemDirectoryHandle, me: Omit<Presence, "seen">) {
  await writeFile(root, `devices/${me.id}.json`, JSON.stringify({ ...me, seen: new Date().toISOString() }) + "\n");
}

export async function leave(root: FileSystemDirectoryHandle, id: string) {
  try {
    await (await root.getDirectoryHandle("devices")).removeEntry(`${id}.json`);
  } catch {
    /* already gone */
  }
}

/** The other devices that have the project open now. */
export async function othersHere(root: FileSystemDirectoryHandle, myId: string, now = Date.now()): Promise<Presence[]> {
  let dir: FileSystemDirectoryHandle;
  try {
    dir = await root.getDirectoryHandle("devices");
  } catch {
    return [];
  }
  const out: Presence[] = [];
  for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) {
    if (!name.endsWith(".json") || name === `${myId}.json`) continue;
    try {
      const p = JSON.parse(await (await (await dir.getFileHandle(name)).getFile()).text()) as Presence;
      if (now - Date.parse(p.seen) < PRESENCE_FRESH_MS) out.push(p);
    } catch {
      /* half-synced file: next time */
    }
  }
  return out;
}

/* ---------- Open ---------- */

export class NotAProjectError extends Error {}

export async function loadProject(root: FileSystemDirectoryHandle): Promise<{ data: ProjectData; state: SaveState }> {
  const state = newSaveState();
  // Every text read is remembered as it was, to tell later whether another device changed it.
  const text = async (f: File, path: string) => {
    const t = await f.text();
    state.known.set(path, t);
    return t;
  };
  const readJson = async (path: string, fallback: string) => {
    const f = await readFile(root, path);
    return JSON.parse(f ? await text(f, path) : fallback);
  };
  const pj = await readFile(root, "project.json");
  if (!pj) throw new NotAProjectError();
  const json = JSON.parse(await text(pj, "project.json")) as ProjectJson;
  if (json.format !== FORMAT) throw new NotAProjectError();

  const readBoards = async () => {
    const boards: Record<string, Postit[]> = await readJson("boards.json", "{}");
    for (const list of Object.values(boards))
      for (const note of list) {
        if (!note.audio || note.audio.startsWith("data:")) continue;
        const path = note.audio;
        const file = await readFile(root, path);
        const ext = path.split(".").pop() ?? "";
        const typed = file && !file.type ? new Blob([file], { type: AUDIO_TYPES[ext] ?? `audio/${ext}` }) : file;
        note.audio = typed ? await blobToDataUrl(typed) : undefined;
        if (!note.audio) continue;
        state.written.add(path);
        state.mediaOnDisk.set(`voice:${path}`, `${note.audio.length}:${note.audio.slice(-48)}`);
      }
    return boards;
  };
  const data: ProjectData = {
    title: json.title,
    kind: json.kind ?? "novel",
    settings: json.settings,
    sections: [],
    docs: {},
    notes: (await readJson("notebook.json", "{}")),
    postits: await readBoards(),
    drawings: {},
    conceptMaps: {},
    highlights: {},
    storyboards: {},
    media: {},
    timeline: { ...emptyTimeline(), ...(await readJson("timeline.json", "{}")) },
    versions: Object.fromEntries(
      Object.entries(
        (await readJson("versions.json", "{}")) as Record<string, (Omit<SceneVersion, "html"> & { markdown: string })[]>,
      ).map(([id, list]) => [id, list.map(({ markdown, ...v }) => ({ ...v, html: markdownToHtml(markdown) }))]),
    ),
    aiLog: (await readJson("ai-log.json", "[]")),
    submissions: (await readJson("submissions.json", "[]")),
  };

  const restore = async (list: StoredNode[]): Promise<BinderNode[]> =>
    Promise.all(
      list.map(async ({ file, children, ...meta }) => {
        const node: BinderNode = { ...meta };
        if (children) node.children = await restore(children);
        if (!file) return node;
        state.written.add(file);
        const f = await readFile(root, file);
        if (!f) return node;
        if (file.endsWith(".fountain")) {
          data.docs[node.id] = fountainToHtml(await text(f, file), json.settings?.scriptFormat);
          const marksPath = file.replace(/\.fountain$/, ".marks.json");
          const marks = await readFile(root, marksPath);
          if (marks) {
            data.docs[node.id] = applyScriptMarks(data.docs[node.id], JSON.parse(await text(marks, marksPath)));
            state.written.add(marksPath);
          }
          const sbPath = file.replace(/\.fountain$/, ".storyboard.json");
          const sb = await readFile(root, sbPath);
          if (sb) {
            const shots: Shot[] = JSON.parse(await text(sb, sbPath)).shots ?? [];
            for (const shot of shots) {
              if (!shot.photo || shot.photo.startsWith("data:")) continue;
              const photoPath = shot.photo;
              const img = await readFile(root, photoPath);
              const ext = photoPath.split(".").pop() ?? "";
              const typed = img && !img.type ? new Blob([img], { type: ext === "svg" ? "image/svg+xml" : `image/${ext.replace("jpg", "jpeg")}` }) : img;
              shot.photo = typed ? await blobToDataUrl(typed) : undefined;
              if (!shot.photo) continue;
              state.written.add(photoPath);
              state.mediaOnDisk.set(`${shot.id}:${photoPath}`, `${shot.photo.length}:${shot.photo.slice(-48)}`);
            }
            data.storyboards[node.id] = shots;
            state.written.add(sbPath);
          }
        }
        else if (TEXT_KINDS.has(node.kind) || node.kind === "folder") data.docs[node.id] = await loadInlineImages(root, markdownToHtml(stripFrontMatter(await text(f, file))), file, state);
        else if (node.kind === "map") data.conceptMaps[node.id] = JSON.parse(await text(f, file));
        else if (node.kind === "drawing") data.drawings[node.id] = JSON.parse(await text(f, file)).elements ?? [];
        else if (node.kind === "media") {
          data.media[node.id] = f;
          node.src = URL.createObjectURL(f);
          state.mediaOnDisk.set(node.id, file);
          const hlPath = file.replace(/\.[^.]+$/, ".highlights.json");
          const hl = await readFile(root, hlPath);
          if (hl) {
            data.highlights[node.id] = JSON.parse(await text(hl, hlPath));
            state.written.add(hlPath);
          }
        }
        return node;
      }),
    );

  for (const s of json.sections) data.sections.push({ id: s.id, nodes: await restore(s.nodes) });
  const art = data.settings.cover?.art;
  if (art && !art.src.startsWith("data:")) {
    const artPath = art.src;
    const img = await readFile(root, artPath);
    const ext = artPath.split(".").pop() ?? "";
    const typed = img && !img.type ? new Blob([img], { type: `image/${ext.replace("jpg", "jpeg")}` }) : img;
    if (typed) {
      const src = await blobToDataUrl(typed);
      data.settings = { ...data.settings, cover: { ...data.settings.cover!, art: { ...art, src } } };
      state.written.add(artPath);
      state.mediaOnDisk.set(`cover:${artPath}`, `${src.length}:${src.slice(-48)}`);
    } else data.settings = { ...data.settings, cover: { ...data.settings.cover!, art: undefined } };
  }
  if (data.settings.mapArea) {
    const tiles = await readFile(root, ATLAS_TILES);
    if (tiles) {
      data.atlasTiles = tiles;
      state.written.add(ATLAS_TILES);
      state.mediaOnDisk.set(`atlas:${ATLAS_TILES}`, data.settings.mapArea.at);
    } else data.settings = { ...data.settings, mapArea: undefined };
  }
  if (json.kind === "screenplay") {
    state.written.add("script.fountain");
    const script = await readFile(root, "script.fountain");
    if (script) await text(script, "script.fountain");
  }
  return { data, state };
}

/* ---------- Choosing folders ---------- */

export const canUseFolders = () => isDesktop() || "showDirectoryPicker" in window;

declare global {
  interface Window {
    showDirectoryPicker(options?: { mode?: "read" | "readwrite"; id?: string }): Promise<FileSystemDirectoryHandle>;
  }
  interface FileSystemHandle {
    queryPermission(d?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
    requestPermission(d?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  }
}

/** Creates `<title>.non` inside a folder the author chooses. */
export async function createProjectFolder(title: string) {
  const parent = isDesktop() ? await pickDesktopFolder() : await window.showDirectoryPicker({ mode: "readwrite", id: "nonpaper-projects" });
  const name = `${title.replace(/[/\\:*?"<>|]/g, "-").trim() || "Untitled"}.non`;
  return parent.getDirectoryHandle(name, { create: true });
}

export async function pickProjectFolder() {
  if (isDesktop()) return pickDesktopProject();
  return window.showDirectoryPicker({ mode: "readwrite", id: "nonpaper-projects" });
}

/* ---------- Remembering the last project (IndexedDB keeps folder handles) ---------- */

function idb<T>(run: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode = "readonly"): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("nonpaper", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("handles");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = run(open.result.transaction("handles", mode).objectStore("handles"));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

// In the desktop app a folder is just a path, kept in localStorage.
const LAST = "nonpaper:lastProject";

/** A number for a project folder in the browser, the same every time: two folders may have the same name. */
export async function handleKey(h: FileSystemDirectoryHandle): Promise<number> {
  for (let n = 0; ; n++) {
    const key = `backup:${h.name}:${n}`;
    const known = await idb<FileSystemDirectoryHandle | undefined>((s) => s.get(key) as IDBRequest<FileSystemDirectoryHandle | undefined>);
    if (known && !(await known.isSameEntry(h))) continue;
    if (!known) await idb((s) => s.put(h, key), "readwrite");
    return n;
  }
}

export const rememberProject = async (h: FileSystemDirectoryHandle) => {
  if (isDesktop()) return localStorage.setItem(LAST, pathOf(h));
  await idb((s) => s.put(h, "last"), "readwrite");
};
export const forgetProject = async () => {
  if (isDesktop()) return localStorage.removeItem(LAST);
  await idb((s) => s.delete("last"), "readwrite");
};
export const lastProject = async (): Promise<FileSystemDirectoryHandle | undefined> => {
  if (isDesktop()) {
    const path = localStorage.getItem(LAST);
    return path ? asHandle(path) : undefined;
  }
  return idb<FileSystemDirectoryHandle | undefined>((s) => s.get("last") as IDBRequest<FileSystemDirectoryHandle | undefined>).catch(
    () => undefined,
  );
};
