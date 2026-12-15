import type { Editor } from "@tiptap/core";

export type LetterCase = "upper" | "lower" | "title";

/** A letter starts a word unless a letter, a digit or an apostrophe comes before it. */
export function toCase(text: string, how: LetterCase, locale: string, before = ""): string {
  if (how === "upper") return text.toLocaleUpperCase(locale);
  if (how === "lower") return text.toLocaleLowerCase(locale);
  let last = before.slice(-1);
  return Array.from(text, (c) => {
    const start = !/[\p{L}\p{N}'’]/u.test(last);
    last = c;
    return start ? c.toLocaleUpperCase(locale) : c.toLocaleLowerCase(locale);
  }).join("");
}

/** Changes the case of the selected words: bold, notes and the rest of the formatting stay. */
export function changeCase(editor: Editor, how: LetterCase, locale: string) {
  const { state, view } = editor;
  const { from, to } = state.selection;
  if (from === to) return false;
  const tr = state.tr;
  state.doc.nodesBetween(from, to, (node, pos, parent) => {
    if (!node.isText || !node.text) return;
    const a = Math.max(from, pos);
    const b = Math.min(to, pos + node.nodeSize);
    const start = parent ? state.doc.resolve(a).parentOffset : 0;
    const before = parent ? parent.textBetween(Math.max(0, start - 1), start) : "";
    const now = node.text.slice(a - pos, b - pos);
    const next = toCase(now, how, locale, before);
    // Some letters change length (ß becomes SS): later positions follow the changes made so far.
    if (next !== now) tr.replaceWith(tr.mapping.map(a), tr.mapping.map(b, -1), state.schema.text(next, node.marks));
  });
  if (!tr.docChanged) return false;
  view.dispatch(tr);
  view.focus();
  return true;
}
