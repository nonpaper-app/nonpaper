import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";

export type Tidy = "spaces" | "empty" | "curly" | "straight";

interface Edit {
  from: number;
  to: number;
  text: string;
}

/** Double spaces, spaces before a comma or a full stop, and spaces at the ends of the paragraph. */
export function spaceEdits(text: string): Edit[] {
  const out: Edit[] = [];
  for (const m of text.matchAll(/^[ \u00a0]+|[ \u00a0]+$|(?<=\S) +(?=[,.;:!?…)\]»”](?!\.\.))| {2,}/g)) {
    const inner = m.index > 0 && m.index + m[0].length < text.length && /^ +$/.test(m[0]) && !/[,.;:!?…)\]»”]/.test(text[m.index + m[0].length]);
    out.push({ from: m.index, to: m.index + m[0].length, text: inner ? " " : "" });
  }
  return out;
}

/** Straight quotes and apostrophes into the language's own, and three dots into an ellipsis. */
export function curlyEdits(text: string, language: string): Edit[] {
  const [open, close] = language.startsWith("it") ? ["«", "»"] : ["“", "”"];
  const out: Edit[] = [];
  const opens = (i: number) => i === 0 || /[\s([{—–«“‘\ufffc]/.test(text[i - 1]);
  for (const m of text.matchAll(/"|'|\.{3}/g)) {
    const i = m.index;
    const before = text[i - 1] ?? "";
    const put = (s: string) => out.push({ from: i, to: i + m[0].length, text: s });
    if (m[0] === "...") {
      if (before !== "." && text[i + 3] !== ".") put("…");
    } else if (/\d/.test(before) && !/\p{L}/u.test(text[i + 1] ?? "") && m[0] === "'") {
      // Feet and minutes (6'): left as they are.
    } else if (m[0] === '"') put(opens(i) ? open : close);
    // An apostrophe at the start of a word ('900, 'ndrangheta, 'em) curls like any other, unless a quotation closes later.
    else put(opens(i) && !language.startsWith("it") && !/^'(\d|em\b|tis\b|twas\b|til\b|cause\b)/i.test(text.slice(i)) && /'(?!\p{L})/u.test(text.slice(i + 1)) ? "‘" : "’");
  }
  return out;
}

export function straightEdits(text: string): Edit[] {
  const to: Record<string, string> = { "«": '"', "»": '"', "“": '"', "”": '"', "„": '"', "‘": "'", "’": "'", "…": "..." };
  return [...text.matchAll(/[«»“”„‘’…]/g)].map((m) => ({ from: m.index, to: m.index + 1, text: to[m[0]] }));
}

/** A paragraph's text with one character for whatever is not text, so offsets match the document. */
const textOf = (node: PmNode) => node.textBetween(0, node.content.size, undefined, "\ufffc");

/** Puts the selection in order, or the whole text when nothing is selected. One step back undoes it. Returns how many changes. */
export function tidy(editor: Editor, what: Tidy, language = document.documentElement.lang || "it"): number {
  const { state, view } = editor;
  const { from, to, empty } = state.selection;
  const [a, b] = empty ? [0, state.doc.content.size] : [from, to];
  const tr = state.tr;
  let count = 0;
  if (what === "empty") {
    const gone: [number, number][] = [];
    state.doc.forEach((node, pos) => {
      if (node.type.name === "paragraph" && !node.content.size && pos + node.nodeSize > a && pos < b) gone.push([pos, pos + node.nodeSize]);
    });
    // A document always keeps one paragraph.
    if (gone.length === state.doc.childCount) gone.pop();
    for (const [x, y] of gone.reverse()) tr.delete(x, y);
    count = gone.length;
  } else {
    const edits: Edit[] = [];
    state.doc.nodesBetween(a, b, (node, pos) => {
      if (!node.isTextblock) return true;
      const text = textOf(node);
      const found = what === "spaces" ? spaceEdits(text) : what === "curly" ? curlyEdits(text, language) : straightEdits(text);
      for (const e of found) if (pos + 1 + e.from >= a && pos + 1 + e.to <= b) edits.push({ from: pos + 1 + e.from, to: pos + 1 + e.to, text: e.text });
      return false;
    });
    for (const e of edits.sort((x, y) => y.from - x.from)) {
      // The new characters keep the look of the ones they replace.
      if (e.text) tr.replaceWith(e.from, e.to, state.schema.text(e.text, state.doc.nodeAt(e.from)?.marks));
      else tr.delete(e.from, e.to);
    }
    count = edits.length;
  }
  // A step of its own in the history, not joined to the words just typed.
  if (tr.docChanged) view.dispatch(closeHistory(tr));
  view.focus();
  return count;
}
