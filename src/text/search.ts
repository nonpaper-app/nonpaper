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
  const body = escapeRegExp(query);
  const w = String.raw`[\p{L}\p{M}\p{N}_]`;
  const source = opts.wholeWord ? `(?<!${w})${body}(?!${w})` : body;
  return new RegExp(source, opts.caseSensitive ? "gu" : "giu");
}

/** Every match of the query in the body's text, as [segment, start, end], in document order. */
function* matches(body: HTMLElement, query: string, opts: SearchOptions): Generator<[Segment, number, number]> {
  const re = queryRegExp(query, opts);
  for (const seg of segments(body)) {
    for (const m of seg.text.matchAll(re)) {
      if (m[0].length > 0) yield [seg, m.index, m.index + m[0].length];
    }
  }
}

/** Searches the text content of each HTML document. Empty query: no matches. */
export function findInDocs(docs: Record<string, string>, query: string, opts: SearchOptions = {}): Match[] {
  if (!query) return [];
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
 * Replaces matches of `query` with the literal `replacement` in the text nodes of `html`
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
  const chosen: [Segment, number, number][] = [];
  let index = 0;
  for (const m of matches(body, query, opts)) if (!only || only.has(index++)) chosen.push(m);
  if (chosen.length === 0) return { html, count: 0 };

  // Edit from the last match backwards so earlier offsets stay valid.
  const touched = new Set<Text>();
  for (const [seg, start, end] of chosen.reverse()) {
    const a = nodeAt(seg, start, false);
    const b = nodeAt(seg, end, true);
    const first = seg.nodes[a];
    const startOff = start - seg.starts[a];
    const endOff = end - seg.starts[b];
    if (a === b) {
      first.data = first.data.slice(0, startOff) + replacement + first.data.slice(endOff);
    } else {
      seg.nodes[b].data = seg.nodes[b].data.slice(endOff);
      for (let i = a + 1; i < b; i++) seg.nodes[i].data = "";
      first.data = first.data.slice(0, startOff) + replacement;
      for (let i = a; i <= b; i++) touched.add(seg.nodes[i]);
    }
  }
  for (const node of touched) if (node.data === "") node.remove();
  return { html: body.innerHTML, count: chosen.length };
}
