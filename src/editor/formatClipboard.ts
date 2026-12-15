import type { Editor } from "@tiptap/core";
import { Fragment, Slice, type Mark } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

/** The look at a point of the text: what the words wear, and their paragraph. */
interface Format {
  marks: Mark[];
  block: Record<string, unknown>;
}
let copied: Format | null = null;
export const hasFormat = () => !!copied;

/** Marks that are a look. Links, notes, comments, proof marks and revision colours say something about those words only. */
const LOOKS = new Set(["bold", "italic", "underline", "strike", "highlight", "textStyle", "charStyle", "superscript", "subscript"]);
const BLOCK_ATTRS = ["textAlign", "leading", "spaceAfter", "styleId", "indentLeft", "indentRight", "firstLine", "tabs"];

/** Remembers the look at the cursor, or of the first selected words. */
export function copyFormat(editor: Editor) {
  const { selection, storedMarks, doc } = editor.state;
  const { $from, empty, from } = selection;
  const first = empty ? null : doc.nodeAt(from);
  const marks = (empty ? (storedMarks ?? $from.marks()) : (first?.marks ?? [])).filter((m) => LOOKS.has(m.type.name));
  copied = { marks: [...marks], block: Object.fromEntries(BLOCK_ATTRS.filter((a) => a in $from.parent.attrs).map((a) => [a, $from.parent.attrs[a]])) };
  return true;
}

/**
 * Gives the selection the look copied before. Words inside a paragraph take only the look of words;
 * whole paragraphs, or just the cursor, take the paragraph's too (as in a word processor).
 */
export function pasteFormat(editor: Editor) {
  if (!copied) return false;
  const { block, marks } = copied;
  const { state, view } = editor;
  const { $from, $to, from, to, empty } = state.selection;
  const tr = state.tr;
  const whole = empty || !$from.sameParent($to) || ($from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size);
  if (whole)
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!["paragraph", "heading"].includes(node.type.name)) return;
      const attrs = Object.fromEntries(Object.entries(block).filter(([k]) => k in node.attrs));
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
    });
  if (empty) tr.setStoredMarks(marks);
  else {
    for (const name of LOOKS) if (state.schema.marks[name]) tr.removeMark(from, to, state.schema.marks[name]);
    for (const m of marks) tr.addMark(from, to, m);
  }
  view.dispatch(tr);
  view.focus();
  return true;
}

/* ---------- Paste and match style ---------- */

/** Text put in with the look of where it goes: each line a paragraph like the one at the cursor. */
export function insertPlain(view: EditorView, text: string) {
  const { state } = view;
  const { $from } = state.selection;
  const marks = (state.storedMarks ?? $from.marks()).filter((m) => LOOKS.has(m.type.name));
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split(/\n+/);
  const inline = (line: string) => {
    const nodes = line.split("\t").flatMap((part, i) => [
      ...(i ? [state.schema.nodes.tab ? state.schema.nodes.tab.create() : state.schema.text(" ")] : []),
      ...(part ? [state.schema.text(part, marks)] : []),
    ]);
    return Fragment.from(nodes);
  };
  const { pageBreak: _b, ...attrs } = $from.parent.attrs;
  const blocks = lines.map((l) => $from.parent.type.create(attrs, inline(l)));
  if (!blocks.length) return;
  view.dispatch(state.tr.replaceSelection(new Slice(Fragment.from(blocks), 1, 1)).scrollIntoView());
}

/** The editor waiting for a paste to take as plain text. */
let armed: { view: EditorView; timer: number } | null = null;
const disarm = () => {
  if (armed) window.clearTimeout(armed.timer);
  armed = null;
};
/** Called for every paste: true when it was taken as plain text. */
export function takePlainPaste(view: EditorView, event: ClipboardEvent) {
  if (armed?.view !== view) return false;
  disarm();
  const text = event.clipboardData?.getData("text/plain");
  if (!text) return false;
  insertPlain(view, text);
  return true;
}

/**
 * Pastes without the look the text had. From the keyboard the browser's own paste is waited for, since
 * reading the clipboard asks for permission; where the key does not paste by itself, the clipboard is read.
 */
export function pastePlain(editor: Editor, fromKey = false): "native" | true {
  const { view } = editor;
  const read = async () => {
    disarm();
    try {
      const text = await navigator.clipboard.readText();
      if (text && !editor.isDestroyed) insertPlain(view, text);
    } catch (e) {
      console.warn("[paste]", e);
    }
    if (!editor.isDestroyed) view.focus();
  };
  if (!fromKey) {
    void read();
    return true;
  }
  disarm();
  armed = { view, timer: window.setTimeout(() => void read(), 120) };
  return "native";
}
