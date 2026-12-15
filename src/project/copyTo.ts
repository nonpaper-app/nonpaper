import type { BinderNode, Section, SectionId } from "../data/sample";
import { NotAProjectError, FORMAT, FORMAT_VERSION, newSaveState, othersHere, saveProject, type ProjectData, type ProjectSettings } from "./format";
import { defaultStatuses } from "./lists";
import { asFolder, MemoryFolder } from "./memoryFolder";
import { emptyContent, flattenNodes, renew, type Content } from "./pieces";
import type { TypeStyle } from "../editor/styles";
import { citedIn } from "../export/source";
import { emptyTimeline } from "../timeline/types";

/**
 * Copies items of the open project into another `.non` folder, as if they had been made there.
 * Only new files are written, under names nothing has, at the end of each section; the few shared files
 * (project.json, notebook.json, boards.json, versions.json) are read, added to and written back, with
 * everything else in them as it was. project.json goes last: until then the other project does not know
 * of the copies, and if anything fails the new files are taken away.
 *
 * Refused: the project itself, one that is open on any device, one made by a newer Nonpaper, one that
 * changed while the copies were being prepared.
 */
export class CopyError extends Error {
  constructor(public why: "same" | "open" | "changed" | "newer" | "empty") {
    super(why);
  }
}

type Item = { id: string; name: string; color: string };
interface Stored {
  id: string;
  file?: string;
  children?: Stored[];
}
interface Json {
  format: string;
  version: number;
  kind?: ProjectData["kind"];
  settings: ProjectSettings;
  sections: { id: SectionId; nodes: Stored[] }[];
}

const SHARED = ["project.json", "notebook.json", "boards.json", "versions.json"] as const;

async function text(root: FileSystemDirectoryHandle, name: string): Promise<string | null> {
  try {
    return await (await (await root.getFileHandle(name)).getFile()).text();
  } catch (e) {
    if ((e as DOMException)?.name === "NotFoundError") return null;
    throw e;
  }
}
async function folderOf(root: FileSystemDirectoryHandle, path: string, create: boolean) {
  let d = root;
  for (const part of path.split("/").slice(0, -1)) d = await d.getDirectoryHandle(part, { create });
  return d;
}
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
async function has(root: FileSystemDirectoryHandle, path: string, what: "file" | "folder" = "file") {
  try {
    const d = await folderOf(root, path, false);
    await (what === "file" ? d.getFileHandle(nameOf(path)) : d.getDirectoryHandle(nameOf(path)));
    return true;
  } catch (e) {
    // A file where a folder is asked for (or the reverse) takes the name all the same.
    return (e as DOMException)?.name !== "NotFoundError";
  }
}
async function write(root: FileSystemDirectoryHandle, path: string, data: Blob | string) {
  const w = await (await (await folderOf(root, path, true)).getFileHandle(nameOf(path), { create: true })).createWritable();
  await w.write(data);
  await w.close();
}

/** The items chosen, without those inside a folder that is chosen too. */
export function pickItems(sections: Section[], ids: string[]): Section[] {
  const want = new Set(ids);
  const walk = (nodes: BinderNode[]): BinderNode[] => nodes.flatMap((n) => (want.has(n.id) ? [n] : walk(n.children ?? [])));
  return sections.filter((s) => s.id !== "trash").map((s) => ({ id: s.id, nodes: walk(s.nodes) })).filter((s) => s.nodes.length);
}

/** A list of the other project with the names it lacks added, and the id each of ours has there. */
function matchList(ours: Item[], theirs: Item[], used: Set<string>): { list: Item[]; ids: Map<string, string> } {
  const list = [...theirs];
  const ids = new Map<string, string>();
  for (const it of ours) {
    if (!used.has(it.id)) continue;
    const same = it.name ? list.find((x) => x.name.toLowerCase() === it.name.toLowerCase()) : list.find((x) => x.id === it.id && !x.name);
    if (same) ids.set(it.id, same.id);
    else {
      const id = list.some((x) => x.id === it.id) ? `${it.id}-${Math.random().toString(36).slice(2, 7)}` : it.id;
      list.push({ ...it, id });
      ids.set(it.id, id);
    }
  }
  return { list, ids };
}

/** A script's paragraphs in a book, and a book's in a script. */
function convertText(html: string, from: ProjectData, to: { script: boolean; comic: boolean }): string {
  const script = from.kind === "screenplay";
  if (script && !to.script) return html.replace(/<p\b[^>]*\bdata-sp="[^"]*"[^>]*>/g, "<p>");
  if (!script && !to.script) return html;
  if (script) return to.comic ? html : html.replace(/data-sp="panel"/g, 'data-sp="action"');
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  return [...doc.body.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li")]
    .filter((e) => !e.querySelector("p,li") && e.textContent?.trim())
    .map((e) => `<p data-sp="action">${e.innerHTML}</p>`)
    .join("");
}

/** `startStyles`: the styles a project has before the writer changes any, for one that has not stored its own. */
export async function copyToProject(target: FileSystemDirectoryHandle, source: ProjectData, ids: string[], isSame: (h: FileSystemDirectoryHandle) => boolean | Promise<boolean>, startStyles: TypeStyle[] = []): Promise<{ title: string; count: number }> {
  if (await isSame(target)) throw new CopyError("same");
  const read: Record<string, string | null> = {};
  for (const name of SHARED) read[name] = await text(target, name);
  if (!read["project.json"]) throw new NotAProjectError();
  const json = JSON.parse(read["project.json"]) as Json & { title: string };
  if (json.format !== FORMAT) throw new NotAProjectError();
  if (json.version > FORMAT_VERSION) throw new CopyError("newer");
  // Any device counts, this one too: the project may be open in another window.
  if ((await othersHere(target, "")).length) throw new CopyError("open");

  const chosen = pickItems(source.sections, ids);
  if (!chosen.length) throw new CopyError("empty");
  const content: Content = { ...emptyContent(), ...source };
  const to = { script: json.kind === "screenplay", comic: json.settings.scriptFormat === "comic" };
  const scenes = new Set(flattenNodes(chosen.flatMap((s) => s.nodes)).filter((n) => n.kind === "scene").map((n) => n.id));
  content.docs = Object.fromEntries(Object.entries(source.docs).map(([id, html]) => [id, scenes.has(id) ? convertText(html, source, to) : html]));
  const fresh = renew(chosen, content);

  // Statuses, labels and keywords meet by name; the ones the other project lacks are added to it.
  const nodes = flattenNodes(fresh.sections.flatMap((s) => s.nodes));
  const match = (key: "statuses" | "labels" | "keywords", of: (n: BinderNode) => string[], base: Item[] = []) => {
    const used = new Set(nodes.flatMap(of));
    const theirs = json.settings[key] ?? base;
    const m = matchList(source.settings[key] ?? base, theirs, used);
    return { ids: m.ids, changed: m.list.length > theirs.length ? { [key]: m.list } : {} };
  };
  const statuses = match("statuses", (n) => (n.status ? [n.status] : []), defaultStatuses);
  const labels = match("labels", (n) => (n.label ? [n.label] : []));
  const keywords = match("keywords", (n) => n.keywords ?? []);
  // The writer's own fields meet by name and type.
  const ownFields = source.settings.fields ?? [];
  const theirFields = [...(json.settings.fields ?? [])];
  const fieldIds = new Map<string, string>();
  for (const id of new Set(nodes.flatMap((n) => Object.keys(n.fields ?? {})))) {
    const f = ownFields.find((x) => x.id === id);
    if (!f) continue;
    let there = theirFields.find((x) => x.type === f.type && x.name.toLowerCase() === f.name.toLowerCase());
    if (!there) theirFields.push((there = { ...f, id: theirFields.some((x) => x.id === f.id) ? `${f.id}-${Math.random().toString(36).slice(2, 7)}` : f.id }));
    fieldIds.set(id, there.id);
  }
  // Styles and cited works the texts use, when the other project has none under the same id or key.
  const texts = [...Object.values(fresh.content.docs), ...Object.values(fresh.content.notes)].join("\n");
  const styles = (source.settings.styles ?? []).filter((s) => s.name && (texts.includes(`data-style="${s.id}"`) || texts.includes(`data-cstyle="${s.id}"`)) && !json.settings.styles?.some((x) => x.id === s.id));
  const works = Object.fromEntries(citedIn([texts]).flatMap((k) => (source.settings.references?.[k] && !json.settings.references?.[k] ? [[k, source.settings.references[k]]] : [])));
  const settle = (n: BinderNode): BinderNode => {
    // Plotlines belong to the timeline of the other project: these items are on none of its.
    const { status, label, keywords: words, fields, plotlines: _p, pos: _pos, children, ...rest } = n;
    void _p, _pos;
    const values = Object.entries(fields ?? {}).flatMap(([id, v]) => (fieldIds.has(id) ? [[fieldIds.get(id)!, v]] : []));
    const kept = words?.flatMap((k) => keywords.ids.get(k) ?? []);
    return {
      ...rest,
      ...(status && statuses.ids.has(status) && { status: statuses.ids.get(status) }),
      ...(label && labels.ids.has(label) && { label: labels.ids.get(label) }),
      ...(kept?.length && { keywords: kept }),
      ...(values.length && { fields: Object.fromEntries(values) }),
      ...(children && { children: children.map(settle) }),
    };
  };
  const sections = fresh.sections.map((s) => ({ ...s, nodes: s.nodes.map(settle) }));

  // The copies alone, saved as a project in memory: their files are then given free names over there.
  const small: ProjectData = {
    title: json.title,
    kind: json.kind ?? "novel",
    settings: { storyYear: json.settings.storyYear, dailyGoal: 0, manuscriptLanguage: json.settings.manuscriptLanguage, dictionary: "", ...(json.settings.scriptFormat && { scriptFormat: json.settings.scriptFormat }) },
    sections,
    ...fresh.content,
    timeline: emptyTimeline(),
    aiLog: [],
    submissions: [],
  };
  const memory = new MemoryFolder();
  await saveProject(asFolder(memory), small, newSaveState());
  const files = memory.files();
  const part = async (name: string) => JSON.parse(await files.get(name)!.text());
  const added = (await part("project.json")) as Json;

  /** Old beginning of a path and its new one. */
  const moves: [string, string][] = [];
  const taken = new Set<string>();
  const free = async (dir: string, base: string, ends: string[], folder: boolean) => {
    for (let n = 1; ; n++) {
      const name = `${dir}${base}${n > 1 ? `-${n}` : ""}`;
      if (taken.has(name)) continue;
      const used = folder ? await has(target, name, "folder") : (await Promise.all(ends.map((e) => has(target, name + e)))).some(Boolean);
      if (used) continue;
      taken.add(name);
      return name;
    }
  };
  for (const s of added.sections) {
    const there = json.sections.find((x) => x.id === s.id)?.nodes.length ?? 0;
    for (const [i, n] of s.nodes.entries()) {
      const under = (list: Stored[]): string[] => list.flatMap((x) => [...(x.file ? [x.file] : []), ...under(x.children ?? [])]);
      for (const file of under([n])) {
        if (moves.some(([from]) => from.endsWith("/") && file.startsWith(from))) continue;
        const parts = file.split("/");
        const flat = ["maps", "drawings", "media"].includes(parts[0]);
        const inFolder = !flat && parts.length > 2;
        // The number in front follows the order of the section.
        const top = parts[1].replace(/^\d+/, String(there + i + 1).padStart(2, "0"));
        if (inFolder) moves.push([`${parts[0]}/${parts[1]}/`, `${await free(`${parts[0]}/`, top, [], true)}/`]);
        else {
          const stem = file.slice(0, file.lastIndexOf("."));
          const ends = [...files.keys()].filter((f) => f.startsWith(`${stem}.`)).map((f) => f.slice(stem.length));
          moves.push([`${stem}.`, `${await free(`${parts[0]}/`, top.slice(0, top.lastIndexOf(".")), ends.length ? ends : [file.slice(stem.length)], false)}.`]);
        }
      }
    }
  }
  const moved = (path: string) => {
    const m = moves.find(([from]) => path.startsWith(from));
    return m ? m[1] + path.slice(m[0].length) : path;
  };
  const place = (list: Stored[]): Stored[] => list.map((n) => ({ ...n, ...(n.file && { file: moved(n.file) }), ...(n.children && { children: place(n.children) }) }));

  const made: string[] = [];
  const undo = async () => {
    for (const path of made) await folderOf(target, path, false).then((d) => d.removeEntry(nameOf(path))).catch(() => undefined);
  };
  try {
    for (const [path, data] of files) {
      // The project's own files at the top are not copies; what is left are texts, media and drawings.
      if (!path.includes("/")) continue;
      const to = moved(path);
      if (await has(target, to)) {
        // Pictures in the text are named after their content: the same name is the same picture.
        if (to.startsWith("media/inline/")) continue;
        throw new CopyError("changed");
      }
      made.push(to);
      await write(target, to, data);
    }
    // Nothing may have changed in the meantime, here or on another device.
    for (const name of SHARED) if ((await text(target, name)) !== read[name]) throw new CopyError("changed");
    if ((await othersHere(target, "")).length) throw new CopyError("open");
  } catch (e) {
    await undo();
    throw e;
  }

  const next = {
    ...json,
    settings: { ...json.settings, ...statuses.changed, ...labels.changed, ...keywords.changed,
      ...(theirFields.length > (json.settings.fields?.length ?? 0) && { fields: theirFields }),
      ...(styles.length && { styles: [...(json.settings.styles ?? startStyles), ...styles] }),
      ...(Object.keys(works).length && { references: { ...json.settings.references, ...works } }),
    },
    sections: [
      ...json.sections.map((s) => ({ ...s, nodes: [...s.nodes, ...place(added.sections.find((x) => x.id === s.id)?.nodes ?? [])] })),
      ...added.sections.filter((s) => !json.sections.some((x) => x.id === s.id)).map((s) => ({ ...s, nodes: place(s.nodes) })),
    ],
  };
  for (const name of ["notebook.json", "boards.json", "versions.json"] as const) {
    const more = await part(name);
    if (Object.keys(more).length) await write(target, name, JSON.stringify({ ...JSON.parse(read[name] ?? "{}"), ...more }, null, 2) + "\n");
  }
  await write(target, "project.json", JSON.stringify(next, null, 2) + "\n");
  return { title: json.title, count: chosen.reduce((n, s) => n + s.nodes.length, 0) };
}

