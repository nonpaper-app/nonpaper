/**
 * Find and replace inside HTML documents without breaking the markup: only text nodes are
 * read and written. A match may span adjacent inline text nodes inside the same block
 * (e.g. "un<span>'altro</span>"), but never crosses a block element or a <br>.
 */

export interface Match {
  docId: string;
  /** nth match in that doc */
  index: number;
  before: string;
  match: string;
  /** ~40 chars of plain-text context each side (within the same block) */
  after: string;
}

export interface SearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  /** The query is a regular expression; a replacement may use $1…$9 and $&. */
  regex?: boolean;
  /** Only text that looks like this; with an empty query, every stretch of it. */
  format?: TextFormat;
}

/** A look to search for: a mark, or a style ("style:quote", "cstyle:thought"). */
export type TextFormat = (typeof textFormats)[number] | `style:${string}` | `cstyle:${string}`;
export const textFormats = ["bold", "italic", "underline", "strike", "highlight", "superscript", "subscript", "link", "font", "size", "color", "comment", "annotation", "revision"] as const;
const LOOK: Record<(typeof textFormats)[number], string> = {
  bold: "strong, b", italic: "em, i", underline: "u", strike: "s, del, strike", highlight: "mark", superscript: "sup:not([data-note])", subscript: "sub", link: "a[href]",
  font: 'span[style*="font-family"]', size: 'span[style*="font-size"]', color: 'span[style^="color"], span[style*=" color"], span[style*=";color"]',
  comment: "span[data-comment]", annotation: "span[data-annotation]", revision: "span[data-rev]",
};
const quoted = (s: string) => `"${s.replace(/["\\]/g, "\\$&")}"`;
/** The elements that give text that look. Styles are in the text as the editor writes them (see editor/styles.ts). */
function selectorOf(f: TextFormat): string {
  if (f.startsWith("cstyle:")) return `span[data-cstyle=${quoted(f.slice(7))}]`;
  if (f.startsWith("style:")) {
    const id = f.slice(6);
    return { h1: "h2", h2: "h3", h3: "h4", quote: "blockquote" }[id] ?? `p[data-style=${quoted(id)}]`;
  }
  return LOOK[f as (typeof textFormats)[number]];
}

const CONTEXT = 40;

const BLOCKS = new Set([
  "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "BODY", "DD", "DIV", "DL", "DT", "FIGCAPTION",
  "FIGURE", "FOOTER", "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV", "OL",
  "P", "PRE", "SECTION", "TABLE", "TBODY", "TD", "TFOOT", "TH", "THEAD", "TR", "UL",
]);
const SKIPPED = new Set(["SCRIPT", "STYLE", "TEMPLATE"]);

/** The text nodes of one block, with their concatenated text. */
interface Segment {
  nodes: Text[];
  /** starts[i] = offset of nodes[i] in `text` */
  starts: number[];
  text: string;
}

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(html, "text/html").body;
}

function closestBlock(node: Node): Element | null {
  for (let el = node.parentElement; el; el = el.parentElement) if (BLOCKS.has(el.tagName)) return el;
  return null;
}

/** Splits the body's text nodes into runs that share a block and are not separated by a <br> or block. */
function segments(body: HTMLElement): Segment[] {
  const out: Segment[] = [];
  let current: Segment | null = null;
  let block: Element | null = null;
  const walk = (node: Node) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child as Text;
        const b = closestBlock(text);
        if (!current || b !== block) {
          current = { nodes: [], starts: [], text: "" };
          out.push(current);
          block = b;
        }
        current.nodes.push(text);
        current.starts.push(current.text.length);
        current.text += text.data;
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (SKIPPED.has(el.tagName)) continue;
        if (el.tagName === "BR" || BLOCKS.has(el.tagName)) current = null;
        walk(el);
        if (BLOCKS.has(el.tagName)) current = null;
      }
    }
  };
  walk(body);
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function queryRegExp(query: string, opts: SearchOptions): RegExp {
  const body = opts.regex ? `(?:${query})` : escapeRegExp(query);
  const w = String.raw`[\p{L}\p{M}\p{N}_]`;
  const source = opts.wholeWord ? `(?<!${w})${body}(?!${w})` : body;
  return new RegExp(source, opts.caseSensitive ? "gu" : "giu");
}

/** What is wrong with a regular expression, in the engine's words; null if it can be used. */
export function queryError(query: string, opts: SearchOptions): string | null {
  if (!opts.regex || !query) return null;
  try {
    new RegExp(query, "u"); // on its own first: "a)(b" would pass inside the group
    queryRegExp(query, opts);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Matches in a plain text (a title, a synopsis, a note), with their context. */
export function findInText(text: string, query: string, opts: SearchOptions = {}): Pick<Match, "before" | "match" | "after">[] {
  if (!query) return [];
  return [...text.matchAll(queryRegExp(query, opts))]
    .filter((m) => m[0])
    .map((m) => ({
      before: text.slice(Math.max(0, m.index - CONTEXT), m.index),
      match: m[0],
      after: text.slice(m.index + m[0].length, m.index + m[0].length + CONTEXT),
    }));
}

/** The texts of the writer's comments in a scene, in order. */
export function commentTexts(html: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const el of parse(html).querySelectorAll("[data-comment]")) {
    // A comment over several formats is several spans with the same id.
    const id = el.getAttribute("data-comment") ?? "";
    const text = el.getAttribute("data-comment-text") ?? "";
    if (text && !seen.has(id)) out.push(text);
    seen.add(id);
  }
  return out;
}

/** Every match of the query in the body's text, as [segment, start, end, groups], in document order. */
function* matches(body: HTMLElement, query: string, opts: SearchOptions): Generator<[Segment, number, number, RegExpMatchArray]> {
  const look = opts.format && selectorOf(opts.format);
  const re = query ? queryRegExp(query, opts) : null;
  for (const seg of segments(body)) {
    // The stretches of the block that have the look, joined where the markup only cuts them.
    const parts: [number, number][] = [];
    if (look)
      seg.nodes.forEach((n, i) => {
        if (!n.data || !n.parentElement?.closest(look)) return;
        const end = seg.starts[i] + n.data.length;
        const last = parts.at(-1);
        if (last && last[1] === seg.starts[i]) last[1] = end;
        else parts.push([seg.starts[i], end]);
      });
    if (!re) {
      for (const [a, b] of parts) if (seg.text.slice(a, b).trim()) yield [seg, a, b, [seg.text.slice(a, b)] as unknown as RegExpMatchArray];
      continue;
    }
    for (const m of seg.text.matchAll(re)) {
      const end = m.index + m[0].length;
      if (m[0].length > 0 && (!look || parts.some(([a, b]) => a <= m.index && end <= b))) yield [seg, m.index, end, m];
    }
  }
}

/** Searches the text content of each HTML document. Empty query and no format: no matches. */
export function findInDocs(docs: Record<string, string>, query: string, opts: SearchOptions = {}): Match[] {
  if (!query && !opts.format) return [];
  const out: Match[] = [];
  for (const [docId, html] of Object.entries(docs)) {
    let index = 0;
    for (const [seg, start, end] of matches(parse(html), query, opts)) {
      out.push({
        docId,
        index: index++,
        before: seg.text.slice(Math.max(0, start - CONTEXT), start),
        match: seg.text.slice(start, end),
        after: seg.text.slice(end, end + CONTEXT),
      });
    }
  }
  return out;
}

/** Index of the node of `seg` that holds text offset `offset` (end-exclusive when `end`). */
function nodeAt(seg: Segment, offset: number, end: boolean): number {
  let i = seg.starts.length - 1;
  while (i > 0 && (end ? seg.starts[i] >= offset : seg.starts[i] > offset)) i--;
  return i;
}

/**
 * Replaces matches of `query` with `replacement` (literal, or with $1 and $& for a regular expression) in the text nodes of `html`
 * and returns the body's serialised HTML. `only` limits it to those match indexes (as in
 * findInDocs). A match spanning several nodes is written into the first one.
 */
export function replaceInHtml(
  html: string,
  query: string,
  replacement: string,
  opts: SearchOptions & { only?: number[] } = {},
): { html: string; count: number } {
  if (!query) return { html, count: 0 };
  const body = parse(html);
  const only = opts.only ? new Set(opts.only) : null;
  const chosen: [Segment, number, number, RegExpMatchArray][] = [];
  let index = 0;
  for (const m of matches(body, query, opts)) if (!only || only.has(index++)) chosen.push(m);
  if (chosen.length === 0) return { html, count: 0 };

  // Edit from the last match backwards so earlier offsets stay valid.
  const touched = new Set<Text>();
  for (const [seg, start, end, m] of chosen.reverse()) {
    const text = opts.regex ? replacement.replace(/\$([$&1-9])/g, (_, c: string) => (c === "$" ? "$" : c === "&" ? m[0] : (m[Number(c)] ?? ""))) : replacement;
    const a = nodeAt(seg, start, false);
    const b = nodeAt(seg, end, true);
    const first = seg.nodes[a];
    const startOff = start - seg.starts[a];
    const endOff = end - seg.starts[b];
    if (a === b) {
      first.data = first.data.slice(0, startOff) + text + first.data.slice(endOff);
    } else {
      seg.nodes[b].data = seg.nodes[b].data.slice(endOff);
      for (let i = a + 1; i < b; i++) seg.nodes[i].data = "";
      first.data = first.data.slice(0, startOff) + text;
      for (let i = a; i <= b; i++) touched.add(seg.nodes[i]);
    }
  }
  for (const node of touched) if (node.data === "") node.remove();
  return { html: body.innerHTML, count: chosen.length };
}
