import { Mark, mergeAttributes, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

/**
 * Red pencil mark: marks the text where the proofreader suggests something.
 * It's only an annotation: the text changes only when the author accepts.
 */
export const ProofMark = Mark.create({
  name: "proof",
  inclusive: false,
  excludes: "",

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-proof-id"),
        renderHTML: (attrs) => ({ "data-proof-id": attrs.id }),
      },
      kind: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-proof-kind"),
        renderHTML: (attrs) => (attrs.kind ? { "data-proof-kind": attrs.kind } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-proof-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "proof" }), 0];
  },
});

export function findProofRange(editor: Editor, id: string) {
  let from = Infinity;
  let to = -Infinity;
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    if (node.marks.some((m) => m.type.name === "proof" && m.attrs.id === id)) {
      from = Math.min(from, pos);
      to = Math.max(to, pos + node.nodeSize);
    }
  });
  return Number.isFinite(from) ? { from, to } : null;
}

/** The author accepts: the marked text is replaced and the mark disappears. */
export function acceptProof(editor: Editor, id: string, replacement: string) {
  const range = findProofRange(editor, id);
  if (!range) return false;
  return editor
    .chain()
    .command(({ tr, state }) => {
      tr.removeMark(range.from, range.to, state.schema.marks.proof);
      tr.insertText(replacement, range.from, range.to);
      return true;
    })
    .run();
}

/** Stet ("let it be"): the mark disappears, the author's text stays. */
export function keepOriginal(editor: Editor, id: string) {
  const range = findProofRange(editor, id);
  if (!range) return false;
  return editor
    .chain()
    .command(({ tr, state }) => {
      tr.removeMark(range.from, range.to, state.schema.marks.proof);
      return true;
    })
    .run();
}

export function revealProof(editor: Editor, id: string) {
  const range = findProofRange(editor, id);
  if (!range) return;
  editor.chain().setTextSelection(range).scrollIntoView().run();
}

/**
 * The document as plain text, one line per paragraph, with a way back from a text offset to a document position.
 * It is how findings computed on text (by the AI or by the repetition check) find their place in the editor.
 */
export function textIndex(doc: PmNode) {
  let text = "";
  // For each run of text: where it starts in `text` and in the document.
  const runs: { at: number; pos: number; len: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (text) text += "\n";
      return true;
    }
    if (node.isText) {
      runs.push({ at: text.length, pos, len: node.text!.length });
      text += node.text;
    } else if (node.type.name === "tab") text += "\t";
    return true;
  });
  const posAt = (offset: number, end = false) => {
    for (const r of runs) {
      if (offset < r.at + r.len || (end && offset === r.at + r.len)) return offset >= r.at ? r.pos + (offset - r.at) : null;
    }
    return null;
  };
  return { text, posAt };
}

/** Where a finding sits in the text: at `at` if given, else at `original` inside the first occurrence of `context`. */
export function locate(text: string, f: { original: string; context?: string; at?: number }) {
  if (f.at !== undefined) return text.slice(f.at, f.at + f.original.length) === f.original ? f.at : -1;
  if (f.context) {
    const c = text.indexOf(f.context);
    if (c >= 0) {
      const i = text.indexOf(f.original, c);
      if (i >= 0 && i + f.original.length <= c + f.context.length) return i;
    }
  }
  return text.indexOf(f.original);
}

/** Marks findings in the editor without touching the text. Returns the ids that found their place. */
export function markFindings(editor: Editor, findings: { id: string; kind: string; original: string; context?: string; at?: number }[]) {
  const { text, posAt } = textIndex(editor.state.doc);
  const placed: string[] = [];
  const type = editor.state.schema.marks.proof;
  const tr = editor.state.tr;
  for (const f of findings) {
    const i = locate(text, f);
    if (i < 0) continue;
    const from = posAt(i);
    const to = posAt(i + f.original.length, true);
    if (from === null || to === null || to <= from) continue;
    // A word already under a mark keeps the first one: two marks on the same word would be unreadable.
    if (editor.state.doc.rangeHasMark(from, to, type)) continue;
    tr.addMark(from, to, type.create({ id: f.id, kind: f.kind }));
    placed.push(f.id);
  }
  // Marks are annotations: they must not be undone with ⌘Z or count as the writer's edit.
  tr.setMeta("addToHistory", false);
  editor.view.dispatch(tr);
  return placed;
}

/** Removes every mark of the given kinds (when a check runs again, its old marks go). */
export function clearFindings(editor: Editor, ids: Set<string>) {
  const type = editor.state.schema.marks.proof;
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const m of node.marks) if (m.type === type && ids.has(m.attrs.id)) tr.removeMark(pos, pos + node.nodeSize, m);
  });
  tr.setMeta("addToHistory", false);
  editor.view.dispatch(tr);
}
