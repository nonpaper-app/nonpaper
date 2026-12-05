import { Extension, Node, getHTMLFromFragment, mergeAttributes } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";

/**
 * Screenplay elements, as in Final Draft and Fountain.
 * Each element is a block; Enter moves to the element that usually follows,
 * Tab cycles the element type, and a new scene heading opens a new scene in the binder.
 */
export const elements = ["heading", "action", "character", "parenthetical", "dialogue", "transition"] as const;
export type Element = (typeof elements)[number];

export const nodeName = (e: Element) => `sp_${e}`;
export const elementOf = (name: string): Element | null =>
  name.startsWith("sp_") ? (name.slice(3) as Element) : null;

/** What Enter creates after each element. */
const nextOnEnter: Record<Element, Element> = {
  heading: "action",
  action: "action",
  character: "dialogue",
  parenthetical: "dialogue",
  dialogue: "action",
  transition: "heading",
};

/** The order Tab walks through. */
const tabCycle: Element[] = ["action", "character", "dialogue", "parenthetical", "transition", "heading"];

const blocks = elements.map((e) =>
  Node.create({
    name: nodeName(e),
    group: "block",
    content: "inline*",
    defining: true,
    parseHTML: () => [{ tag: `p[data-sp="${e}"]`, priority: 100 }],
    renderHTML: ({ HTMLAttributes }) => ["p", mergeAttributes(HTMLAttributes, { "data-sp": e, class: `sp-${e}` }), 0],
  }),
);

export interface ScreenplayOptions {
  /** A second scene heading starts a new scene: the rest of the text moves there. */
  onSplit: ((html: string, heading: string) => void) | null;
  /** Character cues known to the project, already in capitals (e.g. "CATERINA"). */
  characters: () => string[];
}

const HEADING = /^(INT|EST|EXT|I\/E|INT\.\/EST|INT\.\/EXT)\.\s/i;
const TRANSITION = /^[A-ZÀ-Ý ]{3,30}:$/;

export const Screenplay = Extension.create<ScreenplayOptions>({
  name: "screenplay",

  addOptions: () => ({ onSplit: null, characters: () => [] }),

  addExtensions: () => blocks,

  addKeyboardShortcuts() {
    const current = () => {
      const { $from } = this.editor.state.selection;
      return { el: elementOf($from.parent.type.name), $from };
    };
    return {
      Enter: () => {
        const { el, $from } = current();
        if (!el) return false;
        const parent = $from.parent;

        // A character cue completes itself from the project's characters: «CAT» → «CATERINA».
        if (el === "character" && parent.textContent.trim()) {
          const typed = parent.textContent.trim().toUpperCase();
          const match = this.options.characters().filter((c) => c.startsWith(typed));
          if (match.length === 1 && match[0] !== typed) {
            const start = $from.start();
            this.editor.chain().insertContentAt({ from: start, to: start + parent.content.size }, match[0]).run();
          }
        }

        // A scene heading that is not the first one opens a new scene.
        if (el === "heading" && $from.index(0) > 0 && this.options.onSplit) {
          const { state } = this.editor;
          const from = $from.before(1);
          const html = getHTMLFromFragment(state.doc.slice(from, state.doc.content.size).content, state.schema);
          const heading = parent.textContent.trim();
          this.editor.chain().deleteRange({ from, to: state.doc.content.size }).run();
          this.options.onSplit(html.replace(/(<p><\/p>)+$/, "") + `<p data-sp="action"></p>`, heading);
          return true;
        }

        const next = nodeName(nextOnEnter[el]);
        // Enter on an empty element changes it instead of adding blank lines.
        if (!parent.textContent && el !== "action") return this.editor.commands.setNode(nodeName("action"));
        return this.editor.chain().splitBlock().setNode(next).run();
      },
      Tab: () => {
        const { el } = current();
        if (!el) return false;
        return this.editor.commands.setNode(nodeName(tabCycle[(tabCycle.indexOf(el) + 1) % tabCycle.length]));
      },
      "Shift-Tab": () => {
        const { el } = current();
        if (!el) return false;
        return this.editor.commands.setNode(nodeName(tabCycle[(tabCycle.indexOf(el) - 1 + tabCycle.length) % tabCycle.length]));
      },
    };
  },

  addProseMirrorPlugins() {
    // Typing «INT. » or «EST. » turns an action line into a scene heading; «STACCO SU:» into a transition.
    return [
      new Plugin({
        appendTransaction: (trs, _old, state) => {
          if (!trs.some((t) => t.docChanged)) return null;
          const { $from } = state.selection;
          const parent = $from.parent;
          if (parent.type.name !== nodeName("action")) return null;
          const text = parent.textContent;
          const pos = $from.before();
          if (HEADING.test(text)) return state.tr.setNodeMarkup(pos, state.schema.nodes[nodeName("heading")]);
          if (TRANSITION.test(text) && text === text.toUpperCase())
            return state.tr.setNodeMarkup(pos, state.schema.nodes[nodeName("transition")]);
          return null;
        },
      }),
    ];
  },
});
