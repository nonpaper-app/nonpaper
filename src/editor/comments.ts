import { Mark, mergeAttributes, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

/**
 * The writer's own remarks on the text, as in Scrivener:
 * - comments hang on a stretch of text and are written beside the page (the Comments tab);
 * - annotations are words written inside the text, in colour, that never reach the book or the word count.
 * Both live in the scene's HTML, so they travel with copy and paste and are saved with the text:
 * `<span data-comment="id" data-comment-text="…" data-color="#…">` and `<span data-annotation data-color="#…">`.
 */

export const COMMENT_COLORS = ["#f2c94c", "#8fc1e3", "#f29e9e", "#a9d18e", "#c3a6e0"];
export const ANNOTATION_COLOR = "#c0392b";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    remarks: {
      /** Hangs a new comment on the selection. */
      addComment: (id: string, color?: string) => ReturnType;
      /** Turns the selection into an annotation, or back into text. */
      toggleAnnotation: () => ReturnType;
    };
  }
}

export const Comment = Mark.create({
  name: "comment",
  priority: 95,
  inclusive: false,
  excludes: "",
  addAttributes() {
    return {
      id: { default: "", parseHTML: (el) => el.getAttribute("data-comment") ?? "", renderHTML: (a) => ({ "data-comment": a.id }) },
      text: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-comment-text") ?? "",
        renderHTML: (a) => ({ "data-comment-text": a.text }),
      },
      color: {
        default: COMMENT_COLORS[0],
        parseHTML: (el) => el.getAttribute("data-color") ?? COMMENT_COLORS[0],
        renderHTML: (a) => ({ "data-color": a.color, style: `--comment: ${a.color}` }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-comment]", priority: 100 }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "np-comment" }), 0];
  },
  addCommands() {
    return {
      addComment:
        (id, color = COMMENT_COLORS[0]) =>
        ({ state, commands }) =>
          !state.selection.empty && commands.setMark(this.name, { id, text: "", color }),
    };
  },
});

export const Annotation = Mark.create({
  name: "annotation",
  priority: 96,
  inclusive: true,
  addAttributes() {
    return {
      color: {
        default: ANNOTATION_COLOR,
        parseHTML: (el) => el.getAttribute("data-color") ?? ANNOTATION_COLOR,
        renderHTML: (a) => ({ "data-color": a.color, style: `--annotation: ${a.color}` }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-annotation]", priority: 100 }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-annotation": "", class: "np-annotation" }), 0];
  },
  addCommands() {
    return {
      toggleAnnotation:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
    };
  },
  addKeyboardShortcuts() {
    // Scrivener's own shortcut for annotations.
    return { "Mod-Shift-a": () => this.editor.commands.toggleAnnotation() };
  },
});

export interface CommentInfo {
  id: string;
  text: string;
  color: string;
  /** The text it hangs on. */
  quote: string;
  from: number;
  to: number;
}

/** The comments of a scene, in the order they appear. */
export function commentsIn(doc: PmNode): CommentInfo[] {
  const byId = new Map<string, CommentInfo>();
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    // The writer's annotations inside a comment are not part of the words it quotes.
    const words = node.marks.some((m) => m.type.name === "annotation") ? "" : (node.text ?? "");
    for (const m of node.marks) {
      if (m.type.name !== "comment") continue;
      const id = m.attrs.id as string;
      const c = byId.get(id);
      if (c) {
        c.quote += words;
        c.to = pos + node.nodeSize;
      } else byId.set(id, { id, text: m.attrs.text, color: m.attrs.color, quote: words, from: pos, to: pos + node.nodeSize });
    }
  });
  return [...byId.values()];
}

/** Changes a comment everywhere it hangs (a comment can cover several paragraphs). */
export function updateComment(editor: Editor, id: string, attrs: { text?: string; color?: string } | null) {
  const type = editor.schema.marks.comment;
  const { tr } = editor.state;
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    const m = node.marks.find((x) => x.type === type && x.attrs.id === id);
    if (!m) return;
    tr.removeMark(pos, pos + node.nodeSize, m);
    if (attrs) tr.addMark(pos, pos + node.nodeSize, type.create({ ...m.attrs, ...attrs }));
  });
  if (tr.docChanged) editor.view.dispatch(tr);
}

/** The scene's HTML without annotations: for the word count and every export. */
export function withoutAnnotations(html: string) {
  if (!html.includes("data-annotation")) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.body.querySelectorAll("span[data-annotation]").forEach((s) => s.remove());
  return doc.body.innerHTML;
}

/** The scene's HTML as it goes into the book: no annotations, comments and revision colours reduced to their text. */
export function forBook(html: string) {
  if (!/data-(annotation|comment|rev)/.test(html)) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.body.querySelectorAll("span[data-annotation]").forEach((s) => s.remove());
  doc.body.querySelectorAll("span[data-comment], span[data-rev]").forEach((s) => s.replaceWith(...Array.from(s.childNodes)));
  return doc.body.innerHTML;
}

/** The editor's text without annotations, for the live word count. */
export function countableText(doc: PmNode) {
  let text = "";
  doc.descendants((node) => {
    if (node.isText) {
      if (!node.marks.some((m) => m.type.name === "annotation")) text += node.text;
    } else if (node.type.name === "tab") text += "\t";
    else if (node.isBlock) text += "\n";
  });
  return text;
}
