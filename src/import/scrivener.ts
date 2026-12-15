import type { Goals } from "../project/goals";
import type { ProjectData, ProjectSettings, SceneVersion } from "../project/format";
import { LIST_COLORS, defaultStatuses } from "../project/lists";
import type { BinderNode, NodeKind, SceneStatus, Section, SectionId } from "../data/sample";
import { emptyTimeline } from "../timeline/types";
import { floatColor, rtfToHtml, rtfToText, type RtfComment } from "./rtf";

/**
 * Opens a Scrivener project (a .scriv folder, or a zip of one) as a Nonpaper project.
 *
 * - The Draft folder becomes the manuscript: folders stay folders, texts become scenes, in the same order.
 *   A folder (or a text with children) that has its own text keeps its place as a folder, and its text
 *   becomes a first scene inside it with the same title.
 * - Research becomes Research (texts as notes, pictures and PDFs as media). Folders called Characters or
 *   Places (and their Italian names), in Research or at the top of the binder, go to Characters and Places.
 *   Other items at the top of the binder go to Research.
 * - Synopsis, document notes, label, status, keywords, "Include in Compile" and snapshots come along;
 *   comments, linked and inline footnotes, inline annotations and pictures stay in the text.
 * - What cannot come along is listed in the report, with stable keys the interface translates.
 *
 * Reads Scrivener 3 (Files/Data/<UUID>/content.rtf) and, for the text and its synopsis and notes,
 * Scrivener 2 (Files/Docs/<ID>.rtf). Runs in the browser: no Node APIs.
 */

export interface ScrivFiles {
  /** Paths relative to the .scriv folder, with "/" separators. */
  list(): string[];
  read(path: string): Promise<Uint8Array | undefined>;
}

export interface ScrivReportItem {
  kind: string;
  count: number;
  detail?: string;
}

export interface ScrivImport {
  project: ProjectData;
  report: ScrivReportItem[];
}

export class NotAScrivenerProjectError extends Error {
  constructor() {
    super("No .scrivx file in the Scrivener project");
  }
}

/** Files from a map of paths (a zip, a test). A single top folder (Novel.scriv/…) is looked through. */
export function scrivFilesFromMap(m: Map<string, Uint8Array>): ScrivFiles {
  const norm = new Map<string, Uint8Array>();
  for (const [k, v] of m) norm.set(k.replace(/\\/g, "/").replace(/^\.?\//, ""), v);
  return { list: () => [...norm.keys()], read: async (p) => norm.get(p) };
}

const utf8 = new TextDecoder("utf-8", { fatal: true });
const latin = new TextDecoder("windows-1252");
const decode = (b: Uint8Array) => {
  try {
    return utf8.decode(b);
  } catch {
    return latin.decode(b);
  }
};

const kids = (el: Element | null | undefined, name?: string) =>
  el ? Array.from(el.children).filter((c) => !name || c.localName === name) : [];
const kid = (el: Element | null | undefined, name: string) => kids(el, name)[0];
const textOf = (el: Element | null | undefined, name: string) => kid(el, name)?.textContent?.trim() ?? "";

function parseXml(s: string): Document | null {
  const doc = new DOMParser().parseFromString(s, "application/xml");
  if (!doc.documentElement || doc.getElementsByTagName("parsererror").length) return null;
  return doc;
}

const unescapeXml = (s: string) =>
  s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[e.toLowerCase()],
  );

/**
 * Elements with their attributes and text, read without an XML parser: comments and styles hold RTF in CDATA,
 * which not every DOMParser outside the browser reads.
 */
function xmlElements(s: string, tag: string) {
  const out: { attrs: Record<string, string>; body: string }[] = [];
  const re = new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, "g");
  for (const m of s.matchAll(re)) {
    const attrs: Record<string, string> = {};
    for (const a of m[1].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1]] = unescapeXml(a[2]);
    const raw = m[2] ?? "";
    const cdata = /<!\[CDATA\[([\s\S]*?)\]\]>/.exec(raw);
    out.push({ attrs, body: cdata ? cdata[1] : unescapeXml(raw) });
  }
  return out;
}

const colorOf = (s: string | null | undefined, fallback = "#9ca3af") => {
  const n = (s ?? "").trim().split(/\s+/).map(Number);
  return n.length >= 3 && n.every(Number.isFinite) ? floatColor(n[0], n[1], n[2]) : fallback;
};

const STATUS: [RegExp, SceneStatus][] = [
  [/^(to ?do|da fare|todo|not started|da iniziare)$/i, "todo"],
  [/^(first draft|prima stesura|bozza|draft|stesura)$/i, "draft"],
  [/^(revised draft|revisione|revised|in revisione|second draft|seconda stesura)$/i, "revision"],
  [/^(final draft|done|definitiva|final|finito|completato|stesura definitiva)$/i, "final"],
];
const statusFor = (name: string) => STATUS.find(([re]) => re.test(name.trim()))?.[1];

const CHARACTERS = /^(characters?|personaggi|character sheets|schede personaggi)$/i;
const PLACES = /^(places?|luoghi|settings?|ambientazioni|locations?|ambientazione)$/i;

const MIME: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", bmp: "image/bmp",
  tif: "image/tiff", tiff: "image/tiff", heic: "image/heic", svg: "image/svg+xml", pdf: "application/pdf",
};
const AUDIO_VIDEO = /^(wav|mp3|m4a|aac|aif|aiff|flac|ogg|mp4|m4v|mov|avi|mkv|webm)$/i;

/** "2006-08-23 19:33:44 +0100" to ISO. */
function isoDate(s: string) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*([+-]\d{2}):?(\d{2})?$/.exec(s.trim());
  const d = new Date(m ? `${m[1]}T${m[2]}${m[3]}:${m[4] ?? "00"}` : s);
  return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

const IT_WORDS = /\b(il|lo|la|gli|le|di|che|non|per|una|sono|della|nel|con|come|anche|perché|questo|più)\b/gi;
const EN_WORDS = /\b(the|and|of|to|is|that|with|was|for|this|you|are|not|have|but|from|which|it's)\b/gi;

export async function importScrivener(files: ScrivFiles): Promise<ScrivImport> {
  const all = files.list();
  const scrivx = all.filter((p) => /\.scrivx$/i.test(p) && !/(^|\/)__MACOSX\//.test(p)).sort((a, b) => a.split("/").length - b.split("/").length)[0];
  if (!scrivx) throw new NotAScrivenerProjectError();
  const base = scrivx.includes("/") ? scrivx.slice(0, scrivx.lastIndexOf("/") + 1) : "";
  const title = scrivx.slice(base.length).replace(/\.scrivx$/i, "");
  const paths = new Set(all);
  const read = async (p: string) => (paths.has(base + p) ? files.read(base + p) : undefined);
  const readText = async (p: string) => {
    const b = await read(p);
    return b ? decode(b) : undefined;
  };

  const xml = parseXml((await readText(scrivx.slice(base.length))) ?? "");
  if (!xml) throw new NotAScrivenerProjectError();
  const root = xml.documentElement;

  const report = new Map<string, { count: number; detail: Set<string> }>();
  const note = (kind: string, n = 1, detail?: string) => {
    const r = report.get(kind) ?? { count: 0, detail: new Set<string>() };
    r.count += n;
    if (detail) r.detail.add(detail);
    report.set(kind, r);
  };

  /* ---------- Project settings ---------- */

  const labels = new Map<string, { id: string; name: string; color: string }>();
  for (const l of kids(kid(kid(root, "LabelSettings"), "Labels"), "Label")) {
    const id = l.getAttribute("ID") ?? "";
    if (!id || id === "-1") continue;
    labels.set(id, { id: `label-${id}`, name: l.textContent?.trim() || id, color: colorOf(l.getAttribute("Color")) });
  }
  const statuses = new Map<string, string>();
  for (const s of kids(kid(kid(root, "StatusSettings"), "StatusItems"), "Status")) {
    const id = s.getAttribute("ID") ?? "";
    if (id && id !== "-1") statuses.set(id, s.textContent?.trim() ?? "");
  }
  const keywords = new Map<string, { id: string; name: string; color: string }>();
  let nestedKeywords = 0;
  const readKeywords = (el: Element | undefined, depth: number) => {
    for (const k of kids(el, "Keyword")) {
      const id = k.getAttribute("ID") ?? "";
      if (depth > 0) nestedKeywords++;
      keywords.set(id, { id: `kw-${id}`, name: textOf(k, "Title") || id, color: colorOf(kid(k, "Color")?.textContent) });
      readKeywords(kid(k, "Children"), depth + 1);
    }
  };
  readKeywords(kid(root, "Keywords"), 0);
  if (nestedKeywords) note("keywordHierarchy", nestedKeywords);

  // Paragraph styles by id, to read the <$Scr_Ps::n> markers of each document.
  const styleNames = new Map<string, string>();
  for (const s of xmlElements((await readText("Files/styles.xml")) ?? "", "Style")) styleNames.set(s.attrs.ID ?? "", s.attrs.Name ?? "");

  /* ---------- Things Nonpaper has no place for ---------- */

  for (const c of kids(kid(root, "Collections"), "Collection")) {
    const type = c.getAttribute("Type") ?? "";
    if (type === "Binder" || type === "RecentSearch") continue;
    note("collections", 1, textOf(c, "Title"));
  }
  const bookmarks = xml.getElementsByTagName("Bookmark").length;
  if (bookmarks) note("bookmarks", bookmarks);
  const targets = kid(root, "ProjectTargets");
  const draftTarget = kid(targets, "DraftTarget");
  const draftWords = Number(draftTarget?.textContent ?? 0);
  // Words of the draft and the day it is due; a target in pages or characters has no counterpart.
  const goals: Goals = {};
  const draftType = (draftTarget?.getAttribute("Type") ?? "Words").toLowerCase();
  if (draftWords > 0 && draftType === "words") goals.words = draftWords;
  else if (draftWords > 0) note("projectTargets", 1, `${draftWords} ${draftType}`);
  const deadline = draftTarget?.getAttribute("Deadline")?.slice(0, 10);
  if (deadline && /^\d{4}-\d\d-\d\d$/.test(deadline) && draftTarget?.getAttribute("IgnoreDeadline") === "No") goals.deadline = deadline;
  const session = kid(targets, "SessionTarget");
  const sessionWords = Number(session?.textContent ?? 0);
  const dailyGoal = session && (session.getAttribute("Type") ?? "Words") === "Words" && sessionWords > 0 ? sessionWords : 500;
  for (const t of kids(kid(kid(root, "SectionTypes"), "TypeDefinitions"), "Type")) note("sectionTypes", 1, t.textContent?.trim());
  if (paths.has(base + "Settings/compile.xml")) note("compileSettings");
  for (const f of kids(kid(root, "CustomMetaDataSettings"), "MetaDataField")) note("customMetadata", 1, textOf(f, "Title") || f.getAttribute("ID") || undefined);

  /* ---------- Binder ---------- */

  const binder = kid(root, "Binder");
  const uuidOf = (el: Element) => el.getAttribute("UUID") ?? el.getAttribute("ID") ?? "";
  const typeOf = (el: Element) => el.getAttribute("Type") ?? "Text";

  const PREFIX: Record<NodeKind, string> = { scene: "sc", folder: "fd", note: "rs", character: "ch", place: "pl", media: "md", drawing: "dr", map: "mp" };
  // Node ids carry the item's UUID, so the same project imported twice gives the same ids.
  const idFor = (kind: NodeKind, uuid: string) => `${PREFIX[kind]}-${uuid.toLowerCase()}`;

  // File names of a document: Scrivener 3 keeps a folder per item, Scrivener 2 a flat folder.
  const dataDir = (uuid: string) => `Files/Data/${uuid}/`;
  const fileOf = (uuid: string, name: "content.rtf" | "notes.rtf" | "synopsis.txt" | "content.comments" | "content.styles") => {
    const v3 = dataDir(uuid) + name;
    if (paths.has(base + v3)) return v3;
    const v2 = name === "content.rtf" ? `Files/Docs/${uuid}.rtf` : name === "notes.rtf" ? `Files/Docs/${uuid}_notes.rtf` : name === "synopsis.txt" ? `Files/Docs/${uuid}_synopsis.txt` : "";
    return v2 && paths.has(base + v2) ? v2 : undefined;
  };
  const mediaOf = (uuid: string) =>
    [dataDir(uuid) + "content.", `Files/Docs/${uuid}.`]
      .flatMap((pre) => all.filter((p) => p.startsWith(base + pre) && !p.slice(base.length + pre.length).includes("/")))
      .find((p) => !/\.(rtf|rtfd|styles|comments|checksum|txt|xml)$/i.test(p));

  const docs: Record<string, string> = {};
  const notes: Record<string, string> = {};
  const media: Record<string, Blob> = {};
  const versions: Record<string, SceneVersion[]> = {};
  const words = { it: 0, en: 0 };
  /** Statuses of the project beyond the four Nonpaper starts with, by name. */
  const ownStatuses = new Map<string, string>();
  const sections: Record<Exclude<SectionId, "trash">, BinderNode[]> = { manuscript: [], research: [], characters: [], places: [], maps: [], drawings: [] };
  // Nonpaper has no links between documents yet: Scrivener's keep their text (see the report).
  const internalLink = () => undefined;
  const commentsOf = async (uuid: string) => {
    const path = fileOf(uuid, "content.comments");
    const out: Record<string, RtfComment> = {};
    for (const c of xmlElements((path && (await readText(path))) || "", "Comment")) {
      out[c.attrs.ID ?? ""] = {
        text: (c.body.trimStart().startsWith("{\\rtf") ? rtfToText(c.body) : c.body).trim(),
        color: colorOf(c.attrs.Color, "#fff3b0"),
        footnote: c.attrs.Footnote === "Yes",
      };
    }
    return out;
  };
  const styleNamesOf = async (uuid: string) => {
    const path = fileOf(uuid, "content.styles");
    const s = path ? await readText(path) : undefined;
    return s ? s.split(",").map((id) => styleNames.get(id.trim()) ?? "") : [];
  };

  /** The text of an item as editor HTML, or null when it has none. */
  const textHtml = async (uuid: string, inManuscript: boolean) => {
    const path = fileOf(uuid, "content.rtf");
    const rtf = path ? await readText(path) : undefined;
    if (!rtf) return null;
    const opts = { comments: await commentsOf(uuid), styleNames: await styleNamesOf(uuid), internalLink };
    const r = rtfToHtml(rtf, opts);
    if (r.stats.internalLinks) note("internalLinks", r.stats.internalLinks);
    if (r.stats.unsupportedImages) note("unsupportedPictures", r.stats.unsupportedImages);
    if (inManuscript) {
      words.it += r.text.match(IT_WORDS)?.length ?? 0;
      words.en += r.text.match(EN_WORDS)?.length ?? 0;
    }
    return { html: r.html, empty: !r.text.trim() && !r.html.includes("<img") && !r.html.includes("data-note"), opts };
  };

  const snapshotsOf = async (uuid: string, opts: Parameters<typeof rtfToHtml>[1]) => {
    const dir = `Snapshots/${uuid}.snapshots/`;
    const rtfs = all.filter((p) => p.startsWith(base + dir) && p.endsWith(".rtf")).map((p) => p.slice(base.length));
    if (!rtfs.length) return [];
    const index = parseXml((await readText(dir + "index.xml")) ?? "");
    const digits = (s: string) => s.replace(/\D/g, "");
    const entries = index
      ? Array.from(index.getElementsByTagName("Snapshot")).map((s) => ({ title: textOf(s, "Title"), date: textOf(s, "Date") }))
      : rtfs.map((p) => ({ title: "", date: p.slice(dir.length, -4) }));
    const out: SceneVersion[] = [];
    for (const [n, e] of entries.entries()) {
      const file = rtfs.find((p) => digits(p.slice(dir.length)) === digits(e.date)) ?? (entries.length === rtfs.length ? rtfs.sort()[n] : undefined);
      const rtf = file ? await readText(file) : undefined;
      if (!rtf) continue;
      const iso = /^\d{4}-\d{2}-\d{2} \d/.test(e.date) ? isoDate(e.date) : isoDate(e.date.replace(/^(\d{4}-\d{2}-\d{2})-(\d{2})-(\d{2})-(\d{2})/, "$1 $2:$3:$4 "));
      out.push({ id: `v-${uuid.toLowerCase()}-${n + 1}`, at: iso, ...(e.title ? { label: e.title } : {}), html: rtfToHtml(rtf, opts).html });
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  };

  const count = (el: Element): number => 1 + kids(kid(el, "Children"), "BinderItem").reduce((n, c) => n + count(c), 0);

  type Place = "manuscript" | "research" | "characters" | "places";
  const TEXT_KIND: Record<Place, NodeKind> = { manuscript: "scene", research: "note", characters: "character", places: "place" };

  /** Metadata common to every node. */
  const describe = async (el: Element, node: BinderNode, where: Place) => {
    const uuid = uuidOf(el);
    const meta = kid(el, "MetaData");
    const synopsisPath = fileOf(uuid, "synopsis.txt");
    const synopsis = synopsisPath ? (await readText(synopsisPath))?.trim() : undefined;
    if (synopsis) node.synopsis = synopsis;
    const label = labels.get(textOf(meta, "LabelID"));
    if (label) node.label = label.id;
    const kws = kids(kid(el, "Keywords"), "KeywordID")
      .map((k) => keywords.get(k.textContent?.trim() ?? "")?.id)
      .filter((k): k is string => !!k);
    if (kws.length) node.keywords = kws;
    if (where === "manuscript" && textOf(meta, "IncludeInCompile") === "No") node.compile = false;
    if (textOf(meta, "IconFileName")) note("customIcons");
    if (kid(meta, "CustomMetaData")) note("customMetadata");
  };

  /** The text side of an item: its document, notes and snapshots, on the node that holds the text. */
  const fillText = async (el: Element, node: BinderNode, where: Place, text: { html: string; opts: Parameters<typeof rtfToHtml>[1] } | null) => {
    const uuid = uuidOf(el);
    docs[node.id] = text?.html ?? "";
    const notesPath = fileOf(uuid, "notes.rtf");
    const notesRtf = notesPath ? await readText(notesPath) : undefined;
    const notesText = notesRtf ? rtfToText(notesRtf).trim() : "";
    if (notesText) notes[node.id] = notesText;
    const snaps = await snapshotsOf(uuid, text?.opts ?? {});
    if (snaps.length) versions[node.id] = snaps;
    if (where === "manuscript") {
      const statusName = statuses.get(textOf(kid(el, "MetaData"), "StatusID"));
      if (statusName) {
        const s = statusFor(statusName);
        if (s) node.status = s;
        else {
          if (!ownStatuses.has(statusName)) ownStatuses.set(statusName, `status-${ownStatuses.size + 1}`);
          node.status = ownStatuses.get(statusName);
        }
      }
    }
  };

  /** One binder item and its children, as nodes of a section. Media go to Research. */
  const convert = async (el: Element, where: Place): Promise<BinderNode[]> => {
    const uuid = uuidOf(el);
    const type = typeOf(el);
    const title = textOf(el, "Title") || "—";
    const children = kids(kid(el, "Children"), "BinderItem");

    if (type === "TrashFolder") {
      if (count(el) > 1) note("trash", count(el) - 1);
      return [];
    }
    if (type === "Image" || type === "PDF" || type === "Media" || type === "WebArchive") {
      const file = mediaOf(uuid);
      const ext = file?.split(".").pop()?.toLowerCase() ?? textOf(kid(el, "MetaData"), "FileExtension").toLowerCase();
      if (type === "WebArchive") note("webArchives", 1, title);
      else if (AUDIO_VIDEO.test(ext) || (type === "Media" && !MIME[ext])) note("audioVideo", 1, title);
      else if (!file) note("missingFiles", 1, title);
      else if (!MIME[ext]) note("otherItems", 1, title);
      else {
        const id = idFor("media", uuid);
        const bytes = (await files.read(file))!;
        const blob = new Blob([bytes as BlobPart], { type: MIME[ext] });
        const node: BinderNode = { id, title, kind: "media", mime: MIME[ext] };
        if (typeof URL.createObjectURL === "function") node.src = URL.createObjectURL(blob);
        media[id] = blob;
        await describe(el, node, "research");
        if (where === "research") return [node];
        note("mediaMoved", 1, title);
        sections.research.push(node);
        return [];
      }
      for (const c of children) sections.research.push(...(await convert(c, "research")));
      return [];
    }
    if (type !== "Text" && type !== "Folder" && type !== "DraftFolder" && type !== "ResearchFolder" && type !== "Root") {
      note("otherItems", 1, title);
      return [];
    }

    const isFolder = type !== "Text" || children.length > 0;
    const text = await textHtml(uuid, where === "manuscript");
    if (!isFolder) {
      const node: BinderNode = { id: idFor(TEXT_KIND[where], uuid), title, kind: TEXT_KIND[where] };
      await describe(el, node, where);
      await fillText(el, node, where, text);
      return [node];
    }
    const folder: BinderNode = { id: idFor("folder", uuid), title, kind: "folder", children: [] };
    await describe(el, folder, where);
    if (text && !text.empty) {
      await fillText(el, folder, where, text);
    } else {
      // Notes of a folder without text still have a place: the notebook of the folder.
      const notesPath = fileOf(uuid, "notes.rtf");
      const notesRtf = notesPath ? await readText(notesPath) : undefined;
      const notesText = notesRtf ? rtfToText(notesRtf).trim() : "";
      if (notesText) notes[folder.id] = notesText;
    }
    for (const c of children) folder.children!.push(...(await convert(c, where)));
    return [folder];
  };

  /** A Characters or Places folder: its children go to that section, the folder itself goes. */
  const intoSection = async (el: Element, where: "characters" | "places") => {
    for (const c of kids(kid(el, "Children"), "BinderItem")) sections[where].push(...(await convert(c, where)));
    const path = fileOf(uuidOf(el), "content.rtf");
    const text = path ? await textHtml(uuidOf(el), false) : null;
    if (text && !text.empty) {
      const node: BinderNode = { id: idFor("note", uuidOf(el)), title: textOf(el, "Title"), kind: "note" };
      await fillText(el, node, "research", text);
      sections.research.push(node);
      note("folderText", 1, node.title);
    }
  };
  const special = (el: Element) => {
    if (typeOf(el) !== "Folder") return null;
    const t = textOf(el, "Title");
    return CHARACTERS.test(t) ? ("characters" as const) : PLACES.test(t) ? ("places" as const) : null;
  };

  for (const el of kids(binder, "BinderItem")) {
    const type = typeOf(el);
    if (type === "DraftFolder") {
      for (const c of kids(kid(el, "Children"), "BinderItem")) sections.manuscript.push(...(await convert(c, "manuscript")));
    } else if (type === "ResearchFolder") {
      for (const c of kids(kid(el, "Children"), "BinderItem")) {
        const s = special(c);
        if (s) await intoSection(c, s);
        else sections.research.push(...(await convert(c, "research")));
      }
    } else if (type === "TrashFolder") {
      await convert(el, "research");
    } else {
      const s = special(el);
      if (s) await intoSection(el, s);
      else {
        note("movedToResearch", 1, textOf(el, "Title"));
        sections.research.push(...(await convert(el, "research")));
      }
    }
  }

  /* ---------- The project ---------- */

  const settings: ProjectSettings = {
    storyYear: new Date().getFullYear(),
    dailyGoal,
    manuscriptLanguage: words.it > words.en ? "it" : "en",
    dictionary: "",
  };
  if (ownStatuses.size)
    settings.statuses = [...defaultStatuses, ...[...ownStatuses].map(([name, id], i) => ({ id, name, color: LIST_COLORS[i % LIST_COLORS.length] }))];
  if (goals.words || goals.deadline) settings.goals = goals;
  if (labels.size) settings.labels = [...labels.values()];
  if (keywords.size) settings.keywords = [...keywords.values()];

  const order: Exclude<SectionId, "trash">[] = ["manuscript", "research", "characters", "places", "maps", "drawings"];
  const project: ProjectData = {
    title,
    kind: "novel",
    settings,
    sections: order.map((id): Section => ({ id, nodes: sections[id] })),
    docs,
    notes,
    postits: {},
    drawings: {},
    conceptMaps: {},
    highlights: {},
    storyboards: {},
    media,
    timeline: emptyTimeline(),
    versions,
    aiLog: [],
    submissions: [],
  };
  return {
    project,
    report: [...report].map(([kind, r]) => ({ kind, count: r.count, ...(r.detail.size ? { detail: [...r.detail].join(", ") } : {}) })),
  };
}
