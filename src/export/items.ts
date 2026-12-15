import { strToU8, zipSync, type Zippable } from "fflate";
import type { BinderNode } from "../data/sample";
import { forBook } from "../editor/comments";
import { htmlToFountain } from "../screenplay/fountain";
import { sectionTypeOf } from "../project/sections";
import { presets, type PrintLayout } from "./layout";
import { parseHtml, plain, type ExportSource } from "./source";

/** Formats that list the manuscript as the binder has it: an outline, a table of its items, one file each. */

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"\n\r\t]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "\n": "&#10;", "\r": "", "\t": "&#9;" })[c]!);

/** OPML 2.0: titles nested as in the binder, each synopsis as the note outliners read (`_note`). */
export function toOpml(src: ExportSource): string {
  const walk = (nodes: BinderNode[], depth: number): string =>
    nodes
      .map((n) => {
        const pad = "  ".repeat(depth);
        const attrs = `text="${xml(n.title)}"${n.synopsis ? ` _note="${xml(n.synopsis)}"` : ""}${n.status && src.names?.statuses[n.status] ? ` _status="${xml(src.names.statuses[n.status])}"` : ""}`;
        return n.children?.length ? `${pad}<outline ${attrs}>\n${walk(n.children, depth + 1)}\n${pad}</outline>` : `${pad}<outline ${attrs}/>`;
      })
      .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>${xml(src.title)}</title>${src.author ? `\n    <ownerName>${xml(src.author)}</ownerName>` : ""}
  </head>
  <body>
${walk(src.nodes ?? [], 2)}
  </body>
</opml>
`;
}

export interface TableLabels {
  columns: Record<"position" | "title" | "type" | "status" | "label" | "keywords" | "synopsis" | "words" | "characters" | "target" | "when" | "book", string>;
  yes: string;
  no: string;
  /** The name of a section type the project always has. */
  type: (id: string) => string;
}

const textOf = (html: string) => parseHtml(html).map((p) => (p.table ? p.table.rows.flat(2).map((r) => r.text).join(" ") : plain(p)));
const countWords = (lines: string[]) => lines.reduce((n, l) => n + (l.match(/[\p{L}\p{N}’']+/gu)?.length ?? 0), 0);

/** Every item of the manuscript in a row, for a spreadsheet. A folder counts all it holds. */
export function itemRows(src: ExportSource, docs: Record<string, string>, l: TableLabels): string[][] {
  const { statuses = {}, labels = {}, keywords = {}, fields = [] } = src.names ?? {};
  const head = [...Object.values(l.columns), ...fields.map((f) => f.name)];
  const rows: string[][] = [];
  const walk = (nodes: BinderNode[], at: string): { words: number; chars: number } =>
    nodes.reduce(
      (sum, n, i) => {
        const position = `${at}${i + 1}`;
        const row: string[] = [];
        rows.push(row);
        const lines = textOf(forBook(docs[n.id] ?? ""));
        const inside = walk(n.children ?? [], `${position}.`);
        const words = countWords(lines) + inside.words;
        const chars = lines.reduce((k, s) => k + s.length, 0) + inside.chars;
        const type = sectionTypeOf(n, src.sections ?? []);
        const cells: Record<keyof TableLabels["columns"], string> = {
          position,
          title: n.title,
          type: n.matter ? l.type(n.matter) : type.name || l.type(type.id),
          status: statuses[n.status ?? ""] ?? "",
          label: labels[n.label ?? ""] ?? "",
          keywords: (n.keywords ?? []).flatMap((k) => keywords[k] ?? []).join(", "),
          synopsis: n.synopsis ?? "",
          words: String(words),
          characters: String(chars),
          target: n.target ? String(n.target) : "",
          when: n.when?.replace("T", " ") ?? "",
          book: n.compile === false ? l.no : l.yes,
        };
        row.push(...(Object.keys(l.columns) as (keyof typeof cells)[]).map((k) => cells[k]), ...fields.map((f) => (n.fields?.[f.id] === "yes" ? l.yes : (n.fields?.[f.id] ?? ""))));
        return { words: sum.words + words, chars: sum.chars + chars };
      },
      { words: 0, chars: 0 },
    );
  walk(src.nodes ?? [], "");
  return [head, ...rows];
}

/**
 * Rows as CSV that a spreadsheet opens with a double click: UTF-8 with its mark, and the separator
 * the language's spreadsheets expect. A text that would be read as a formula is kept a text.
 */
export function toCsv(rows: string[][], language: string): string {
  const sep = new Intl.NumberFormat(language).format(1.5).includes(",") ? ";" : ",";
  const cell = (s: string) => {
    const v = /^(?:[=+@\t\r]|-[^\s\d])/.test(s) ? `'${s}` : s;
    return /["\n\r;,]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  return `\uFEFF${rows.map((r) => r.map(cell).join(sep)).join("\r\n")}\r\n`;
}

export const itemFormats = ["md", "txt", "docx"] as const;
export type ItemFormat = (typeof itemFormats)[number];
export type ItemOptions = {
  format: ItemFormat;
  layout: PrintLayout;
  labels: { by: string; aboutWords: (n: number) => string; charsAndCartelle: (c: number, n: number) => string; contents: string; picture: string };
};

/** A name every system takes, short enough for nested folders. */
const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .replace(/[. ]+$/, "") || "-";

/** A zip with one file for each text, in numbered folders that keep the binder's order; scripts as Fountain. */
export async function itemsZip(src: ExportSource, docs: Record<string, string>, o: ItemOptions): Promise<Uint8Array> {
  const files: Zippable = {};
  const one = async (n: BinderNode): Promise<Uint8Array> => {
    const html = docs[n.id] ?? "";
    if (src.kind === "screenplay") return strToU8(`${htmlToFountain(html, src.scriptFormat)}\n`);
    const single: ExportSource = {
      ...src,
      title: n.title,
      asTyped: true,
      cited: [],
      replacements: undefined,
      sections: undefined,
      chapters: [{ title: n.title, depth: 0, scenes: [{ id: n.id, title: "", paragraphs: parseHtml(html) }] }],
    };
    if (o.format === "docx") {
      const layout = { ...o.layout, titlePage: false, toc: false, end: "", sections: undefined, chapter: { ...o.layout.chapter, start: "page" as const, drop: 0 } };
      return new Uint8Array(await (await (await import("./docx")).manuscriptDocx(single, layout, o.labels)).arrayBuffer());
    }
    if (o.format === "txt") {
      const { toPlainText } = await import("./plainText");
      // The file has the title once, not again as the title of a book.
      return strToU8(toPlainText({ ...single, title: "", author: "" }, o.labels).trimStart());
    }
    const { htmlToMarkdown } = await import("../project/format");
    return strToU8(`# ${n.title}\n\n${htmlToMarkdown(forBook(html)).trim()}\n`);
  };
  const ext = src.kind === "screenplay" ? "fountain" : o.format;
  const walk = async (nodes: BinderNode[], dir: string) => {
    const width = Math.max(2, String(nodes.length).length);
    for (const [i, n] of nodes.entries()) {
      const name = `${String(i + 1).padStart(width, "0")} ${safeName(n.title)}`;
      if (n.kind === "folder") {
        files[`${dir}${name}/`] = new Uint8Array();
        // The folder's own text comes before what it holds.
        if (parseHtml(docs[n.id] ?? "").length) files[`${dir}${name}/${"0".repeat(width)} ${safeName(n.title)}.${ext}`] = await one(n);
        await walk(n.children ?? [], `${dir}${name}/`);
      } else if (n.kind === "scene") files[`${dir}${name}.${ext}`] = await one(n);
    }
  };
  await walk(src.nodes ?? [], `${safeName(src.title)}/`);
  return zipSync(files);
}

/** The layout single Word files use when the project has none. */
export const itemLayout = (language: string) => presets[language.startsWith("it") ? "cartella" : "shunn"];
