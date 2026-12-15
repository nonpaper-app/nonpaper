import { markdownToHtml } from "../project/format";
import { fountainToHtml } from "../screenplay/fountain";
import type { BinderNode } from "../data/sample";
import { rtfToHtml } from "./rtf";
import { sanitizeHtml, safeLink } from "./sanitize";

/**
 * Files brought into the project as text: RTF, plain text, Markdown and HTML become notes, an OPML outline
 * a tree of folders and notes, a script (Final Draft, Fountain) scenes in a script project and a note elsewhere.
 * Every file's HTML goes through sanitizeHtml: nothing in a file can run or call home.
 */

export interface TextImport {
  /** Notes and folders, for Materials. */
  notes: BinderNode[];
  /** Scenes, for the manuscript of a script. */
  scenes: BinderNode[];
  /** The text of every new item, by id. */
  docs: Record<string, string>;
}

export const TEXT_EXTENSIONS = ["rtf", "txt", "md", "markdown", "html", "htm", "opml", "fdx", "fountain"] as const;
const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
export const isTextFile = (name: string) => (TEXT_EXTENSIONS as readonly string[]).includes(extOf(name));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** UTF-8 or UTF-16 by its mark; text that is not valid UTF-8 is read as Windows Latin. */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}

/** Paragraphs are split at blank lines; a file with none has one paragraph per line. */
function plainToHtml(text: string) {
  const clean = text.replace(/\r\n?/g, "\n").trim();
  if (!clean) return "";
  const paras = /\n\s*\n/.test(clean) ? clean.split(/\n\s*\n/) : clean.split("\n");
  return paras
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.split("\n").map((l) => esc(l.trim())).join("<br>")}</p>`)
    .join("");
}

function parseXml(s: string): Element | null {
  const doc = new DOMParser().parseFromString(s.replace(/^﻿/, "").trimStart(), "application/xml");
  return !doc.documentElement || doc.getElementsByTagName("parsererror").length ? null : doc.documentElement;
}
const childrenNamed = (el: Element, name: string) => Array.from(el.children).filter((c) => (c.localName || c.tagName).toLowerCase() === name.toLowerCase());

/** The script in a Final Draft file, as the editor's paragraphs. */
export function fdxToHtml(xml: string): string | null {
  const root = parseXml(xml);
  if (!root || root.tagName !== "FinalDraft") return null;
  const content = childrenNamed(root, "Content")[0];
  if (!content) return null;
  const types: Record<string, string> = { "scene heading": "heading", character: "character", parenthetical: "parenthetical", dialogue: "dialogue", transition: "transition" };
  let out = "";
  const put = (p: Element, dual: boolean) => {
    const twice = childrenNamed(p, "DualDialogue")[0];
    if (twice) {
      let cues = 0;
      for (const q of childrenNamed(twice, "Paragraph")) put(q, q.getAttribute("Type") === "Character" && ++cues === 2);
      return;
    }
    const el = types[(p.getAttribute("Type") ?? "").toLowerCase()] ?? "action";
    let text = childrenNamed(p, "Text")
      .map((x) => x.textContent ?? "")
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (el === "parenthetical") text = text.replace(/^\(|\)$/g, ""); // the editor draws the brackets
    if (text) out += `<p data-sp="${el}"${dual ? ' data-dual="true"' : ""}>${esc(text)}</p>`;
  };
  for (const p of childrenNamed(content, "Paragraph")) put(p, false);
  return out;
}

/** Fountain's title page: "Title: …" lines at the very top, up to the first blank line. */
const withoutTitlePage = (s: string) => {
  const text = s.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  return /^(title|credit|author|authors|source|draft date|contact|copyright|notes|revision|titolo|autore)\s*:/i.test(text) ? text.replace(/^[\s\S]*?(\n\s*\n|$)/, "") : text;
};

const blocksOf = (html: string) => [...new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body.children] as HTMLElement[];

/** A script cut into scenes at its headings. What comes before the first heading is a scene of its own. */
export function splitScenes(html: string, untitled: string): { title: string; html: string }[] {
  const scenes: { title: string; html: string }[] = [];
  for (const p of blocksOf(html)) {
    const heading = p.dataset.sp === "heading";
    if (heading || !scenes.length) scenes.push({ title: heading ? (p.textContent ?? "").trim().toUpperCase() : untitled, html: "" });
    scenes[scenes.length - 1].html += p.outerHTML;
  }
  return scenes;
}

/** A script to be read, outside a script project: headings, names in bold, the rest as paragraphs. */
const scriptAsNote = (html: string) =>
  blocksOf(html)
    .map((p) => {
      const text = esc(p.textContent ?? "");
      const el = p.dataset.sp;
      return el === "heading" ? `<h3>${text}</h3>` : el === "character" ? `<p><strong>${text}</strong></p>` : el === "parenthetical" ? `<p><em>(${text})</em></p>` : `<p>${text}</p>`;
    })
    .join("");

/** null if the file cannot be read as what its name says. */
export function importTextFile(name: string, bytes: Uint8Array, o: { script: boolean; untitled: string; newId: (prefix: string) => string }): TextImport | null {
  const out: TextImport = { notes: [], scenes: [], docs: {} };
  const title = name.replace(/\.[^.]+$/, "") || o.untitled;
  const note = (noteTitle: string, html: string): BinderNode => {
    const id = o.newId("rs");
    out.docs[id] = html;
    return { id, kind: "note", title: noteTitle };
  };
  const ext = extOf(name);
  const text = decodeText(bytes).replace(/^﻿/, "");
  if (ext === "fdx" || ext === "fountain") {
    const html = ext === "fdx" ? fdxToHtml(text) : fountainToHtml(withoutTitlePage(text));
    if (html === null) return null;
    if (o.script)
      for (const s of splitScenes(html, title)) {
        const id = o.newId("sc");
        out.docs[id] = s.html;
        out.scenes.push({ id, kind: "scene", title: s.title || o.untitled, status: "draft" });
      }
    else out.notes.push(note(title, scriptAsNote(html)));
    return out;
  }
  if (ext === "opml") {
    const root = parseXml(text);
    const body = root && childrenNamed(root, "body")[0];
    if (!root || root.tagName.toLowerCase() !== "opml" || !body) return null;
    const walk = (el: Element): BinderNode[] =>
      childrenNamed(el, "outline").map((x) => {
        // Outliners write formatting into the line as HTML (OmniOutliner, Workflowy): as plain text here.
        const label = (new DOMParser().parseFromString(x.getAttribute("text") || x.getAttribute("title") || "", "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim() || o.untitled;
        const written = x.getAttribute("_note") ?? x.getAttribute("note") ?? "";
        const link = safeLink(x.getAttribute("htmlUrl") || x.getAttribute("url") || x.getAttribute("xmlUrl") || "");
        if (childrenNamed(x, "outline").length) return { id: o.newId("ch"), kind: "folder", title: label, ...(written && { synopsis: written.trim() }), children: walk(x) };
        return note(label, plainToHtml(written) + (link ? `<p><a href="${esc(link)}">${esc(link)}</a></p>` : ""));
      });
    const nodes = walk(body);
    const head = childrenNamed(root, "head")[0];
    const heading = (head && childrenNamed(head, "title")[0]?.textContent?.trim()) || title;
    out.notes.push(nodes.length === 1 && nodes[0].kind === "folder" ? nodes[0] : { id: o.newId("ch"), kind: "folder", title: heading, children: nodes });
    return out;
  }
  if (ext === "rtf") {
    if (!text.startsWith("{\\rtf")) return null;
    // RTF is 7-bit, its accents are escaped: each byte must stay itself.
    out.notes.push(note(title, rtfToHtml(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).html));
    return out;
  }
  const html = ext === "md" || ext === "markdown" ? sanitizeHtml(markdownToHtml(text.replace(/^---\n[\s\S]*?\n---\n/, ""))) : ext === "html" || ext === "htm" ? sanitizeHtml(text) : plainToHtml(text);
  out.notes.push(note(title, html));
  return out;
}
