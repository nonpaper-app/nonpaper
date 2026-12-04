import { Mark, mergeAttributes, type Editor } from "@tiptap/core";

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
