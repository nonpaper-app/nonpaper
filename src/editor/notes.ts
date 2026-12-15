import { Mark, Node, mergeAttributes, type Editor } from "@tiptap/core";

/**
 * Notes and citations, for essays and any prose that needs them.
 * - A footnote is an inline point in the text that carries its note (plain text). The number is not
 *   stored: it is the note's place in the scene (CSS counter on screen, recounted on export).
 *   `cite` is the Zotero key when the note is a citation, so the bibliography can be gathered.
 * - A citation in the text (author–date styles, "(Rossi 2020, 12)") is a mark with the same key.
 */
export const Footnote = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      note: { default: "", parseHTML: (el) => el.getAttribute("data-note") ?? "", renderHTML: (a) => ({ "data-note": a.note }) },
      cite: { default: null, parseHTML: (el) => el.getAttribute("data-cite"), renderHTML: (a) => (a.cite ? { "data-cite": a.cite } : {}) },
    };
  },

  parseHTML() {
    // Above the superscript and text-style marks, which also read <sup> and <span>.
    return [{ tag: "sup[data-note]", priority: 100 }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["sup", mergeAttributes(HTMLAttributes, { class: "fn" })];
  },

  addKeyboardShortcuts() {
    return { "Mod-Alt-f": () => this.editor.commands.insertContent({ type: "footnote", attrs: { note: "" } }) };
  },
});

export const Citation = Mark.create({
  name: "citation",
  inclusive: false,
  addAttributes() {
    return { cite: { default: null, parseHTML: (el) => el.getAttribute("data-cite"), renderHTML: (a) => ({ "data-cite": a.cite }) } };
  },
  parseHTML() {
    return [{ tag: "span[data-cite]", priority: 100 }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "cite" }), 0];
  },
});

export interface NoteAt {
  pos: number;
  note: string;
  cite: string | null;
}

/** The footnotes of the open text, in order. */
export function notesOf(editor: Editor): NoteAt[] {
  const out: NoteAt[] = [];
  editor.state.doc.descendants((n, pos) => {
    if (n.type.name === "footnote") out.push({ pos, note: n.attrs.note, cite: n.attrs.cite });
  });
  return out;
}

export function setNote(editor: Editor, pos: number, note: string) {
  const n = editor.state.doc.nodeAt(pos);
  if (n?.type.name !== "footnote") return;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, note }));
}

/** Zotero keys cited in a text, as notes or in-text citations. */
export function citedKeys(html: string): string[] {
  return [...html.matchAll(/data-cite="([^"]+)"/g)].map((m) => m[1]);
}
