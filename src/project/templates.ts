import type { BinderNode, Section } from "../data/sample";
import { emptyTimeline } from "../timeline/types";
import type { ProjectData, ProjectKind, ProjectSettings } from "./format";
import { emptyContent, flattenNodes, renew, type Content } from "./pieces";

/**
 * Project templates: a project's shape to start others from. The writer's own are kept on this computer
 * (IndexedDB) and can be saved to a file; the built-in ones are in the translations (`templates.builtin`),
 * outlines whose cards ask questions: never a line for the text.
 */
export interface Template {
  id: string;
  name: string;
  kind: ProjectKind;
  settings: Partial<ProjectSettings>;
  sections: Section[];
  content: Content;
  plotlines: ProjectData["timeline"]["plotlines"];
}

export interface TemplateParts {
  /** What the scenes say. */
  scenes: boolean;
  /** Characters, places, notes, maps, drawings and media with what they hold. */
  sheets: boolean;
}

/** Settings that describe how the writer works, not this one book: no history, deadline, cover, ISBN or locked pages. */
const kept = ["manuscriptLanguage", "dailyGoal", "tics", "printLayout", "epubLayout", "scriptFormat", "scriptTone", "ownScripts", "ownScript", "styles", "statuses", "labels", "keywords", "fields", "house", "outline"] as const satisfies readonly (keyof ProjectSettings)[];

const withoutProofs = (html: string) => {
  if (!html.includes("data-proof-id")) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.body.querySelectorAll("span[data-proof-id]").forEach((s) => s.replaceWith(...Array.from(s.childNodes)));
  return doc.body.innerHTML;
};

export function makeTemplate(p: ProjectData, name: string, parts: TemplateParts): Template {
  const sheet = new Set(["note", "character", "place"]);
  const clean = (nodes: BinderNode[]): BinderNode[] =>
    nodes.flatMap((n) => {
      const bare = ["media", "drawing", "map"].includes(n.kind);
      // Without what it holds, a picture or a map is nothing; a link to a file is of this computer.
      if ((bare && !parts.sheets) || n.outside) return [];
      const { src: _s, status, bookmarked: _b, children, ...rest } = n;
      void _s, _b;
      return [{ ...rest, ...(status && parts.scenes && { status }), ...(children && { children: clean(children) }) }];
    });
  const sections = p.sections.filter((s) => s.id !== "trash").map((s) => ({ id: s.id, nodes: clean(s.nodes) }));
  const content = emptyContent();
  for (const n of flattenNodes(sections.flatMap((s) => s.nodes))) {
    const whole = sheet.has(n.kind) || ["media", "drawing", "map"].includes(n.kind) ? parts.sheets : parts.scenes;
    if (!whole) continue;
    if (p.docs[n.id]) content.docs[n.id] = withoutProofs(p.docs[n.id]);
    for (const key of ["notes", "postits", "drawings", "conceptMaps", "highlights", "storyboards", "media"] as const)
      if (p[key][n.id] !== undefined) (content[key] as Record<string, unknown>)[n.id] = p[key][n.id];
  }
  return {
    id: `tpl-${Date.now().toString(36)}`,
    name,
    kind: p.kind,
    settings: Object.fromEntries(kept.flatMap((k) => (p.settings[k] === undefined ? [] : [[k, p.settings[k]]]))),
    sections,
    content,
    plotlines: p.timeline.plotlines,
  };
}

const all = ["manuscript", "research", "characters", "places", "maps", "drawings"] as const;

/** A new project from a template. Every item has a new id, so two projects from one template can share items later. */
export function fromTemplate(tpl: Template, title: string, base: ProjectSettings, firstScene: string): ProjectData {
  const { sections, content } = renew(tpl.sections, tpl.content);
  const todo = tpl.settings.statuses?.[0]?.id ?? "todo";
  const ready = (nodes: BinderNode[]): BinderNode[] =>
    nodes.map((n) => ({
      ...n,
      ...(n.kind === "scene" && !n.status && !n.matter && { status: todo }),
      ...(n.kind === "media" && content.media[n.id] && { src: URL.createObjectURL(content.media[n.id]) }),
      ...(n.children && { children: ready(n.children) }),
    }));
  const full: Section[] = all.map((id) => ({ id, nodes: ready(sections.find((s) => s.id === id)?.nodes ?? []) }));
  // The editor needs a text to open.
  if (!flattenNodes(full[0].nodes).some((n) => n.kind === "scene")) full[0].nodes.push({ id: `sc-${Date.now()}`, kind: "scene", title: firstScene, status: todo });
  return {
    title,
    kind: tpl.kind,
    settings: { ...base, ...tpl.settings },
    sections: full,
    ...content,
    timeline: { ...emptyTimeline(), plotlines: tpl.plotlines },
    aiLog: [],
    submissions: [],
  };
}

/* ---------- Built in ---------- */

export const builtinTemplates = ["threeActs", "journey", "mystery", "story", "essay", "article", "sequences"] as const;
export type BuiltinId = (typeof builtinTemplates)[number];

/** An item of a built-in template, as the translations hold it. */
export interface Outline {
  title: string;
  synopsis?: string;
  /** Present: a folder. */
  items?: Outline[];
}
export interface BuiltinText {
  name: string;
  hint: string;
  kind: ProjectKind;
  manuscript: Outline[];
  characters?: Outline[];
  research?: Outline[];
}

export function builtinTemplate(id: BuiltinId, t: BuiltinText): Template {
  let n = 0;
  const nodes = (list: Outline[], kind: "scene" | "character" | "note"): BinderNode[] =>
    list.map((o) => ({
      id: `${o.items ? "ch" : kind === "scene" ? "sc" : kind === "note" ? "nt" : "pc"}-${++n}`,
      kind: o.items ? "folder" : kind,
      title: o.title,
      ...(o.synopsis && { synopsis: o.synopsis }),
      ...(o.items && { children: nodes(o.items, kind) }),
    }));
  return {
    id: `builtin:${id}`,
    name: t.name,
    kind: t.kind,
    settings: {},
    sections: [
      { id: "manuscript", nodes: nodes(t.manuscript, "scene") },
      { id: "characters", nodes: nodes(t.characters ?? [], "character") },
      { id: "research", nodes: nodes(t.research ?? [], "note") },
    ],
    content: emptyContent(),
    plotlines: [],
  };
}

/* ---------- Kept on this computer ---------- */

function store<T>(run: (s: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode = "readonly"): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("nonpaper-templates", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("templates", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("templates", mode);
      const req = run(tx.objectStore("templates"));
      tx.oncomplete = () => (open.result.close(), resolve(req.result));
      tx.onerror = tx.onabort = () => (open.result.close(), reject(tx.error));
    };
  });
}
export const listTemplates = async () => (await store((s) => s.getAll() as IDBRequest<Template[]>)).sort((a, b) => a.name.localeCompare(b.name));
export const keepTemplate = (t: Template) => store((s) => s.put(t), "readwrite");
export const dropTemplate = (id: string) => store((s) => s.delete(id), "readwrite");

/* ---------- As a file ---------- */

const MARK = "nonpaper-template";
const toDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

export async function templateFile(t: Template): Promise<string> {
  const media = Object.fromEntries(await Promise.all(Object.entries(t.content.media).map(async ([id, b]) => [id, await toDataUrl(b)])));
  return JSON.stringify({ type: MARK, version: 1, ...t, content: { ...t.content, media } });
}

/** A template someone made: null when the file is not one. Links to files and web addresses that are not web addresses are left out. */
export async function readTemplate(text: string): Promise<Template | null> {
  try {
    const j = JSON.parse(text) as Template & { type: string; version: number };
    if (j.type !== MARK || j.version !== 1 || typeof j.name !== "string" || !["novel", "essay", "screenplay"].includes(j.kind) || !Array.isArray(j.sections)) return null;
    const node = (n: BinderNode): BinderNode => {
      const { src: _s, outside: _o, url, children, ...rest } = n;
      void _s, _o;
      if (typeof n.id !== "string" || typeof n.title !== "string" || typeof n.kind !== "string") throw new Error("node");
      return { ...rest, ...(url && /^https?:\/\//i.test(url) && { url }), ...(children && { children: children.map(node) }) };
    };
    const content = { ...emptyContent(), ...j.content };
    const media: Record<string, Blob> = {};
    for (const [id, url] of Object.entries((j.content?.media ?? {}) as unknown as Record<string, string>)) {
      const m = /^data:([^;,]+);base64,(.*)$/s.exec(url);
      if (!m || !/^(image|audio|video)\/|^application\/pdf$/.test(m[1])) continue;
      media[id] = new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
    }
    return {
      id: `tpl-${Date.now().toString(36)}`,
      name: j.name,
      kind: j.kind,
      settings: Object.fromEntries(kept.flatMap((k) => (j.settings?.[k] === undefined ? [] : [[k, j.settings[k]]]))),
      sections: j.sections.filter((s) => (all as readonly string[]).includes(s.id)).map((s) => ({ id: s.id, nodes: s.nodes.map(node) })),
      content: { ...content, media },
      plotlines: Array.isArray(j.plotlines) ? j.plotlines : [],
    };
  } catch {
    return null;
  }
}
