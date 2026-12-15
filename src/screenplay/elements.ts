import { Extension, Mark, Node, getHTMLFromFragment, mergeAttributes } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { flows, type Flow, type ScriptFormat } from "./formats";

/**
 * Screenplay elements, as in Final Draft and Fountain, plus the panel of comics. Which ones a script offers,
 * and how they follow each other, depends on its format (formats.ts).
 * Each element is a block; Enter moves to the element that usually follows,
 * Tab cycles the element type, and a new scene heading opens a new scene in the binder.
 */
export const elements = ["heading", "action", "character", "parenthetical", "dialogue", "transition", "panel"] as const;
export type Element = (typeof elements)[number];

export const nodeName = (e: Element) => `sp_${e}`;
export const elementOf = (name: string): Element | null =>
  name.startsWith("sp_") ? (name.slice(3) as Element) : null;

/** A short random id, so a paragraph keeps its identity through edits (locked pages need it). */
export const newPid = () => Math.random().toString(36).slice(2, 10);

/** Gives every screenplay paragraph in some HTML an id, unique within it. */
export function withPids(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const seen = new Set<string>();
  doc.body.querySelectorAll<HTMLElement>("p[data-sp]").forEach((p) => {
    if (!p.dataset.pid || seen.has(p.dataset.pid)) p.dataset.pid = newPid();
    seen.add(p.dataset.pid);
  });
  return doc.body.innerHTML;
}

const blocks = elements.map((e) =>
  Node.create({
    name: nodeName(e),
    group: "block",
    content: "inline*",
    defining: true,
    addAttributes: () => ({
      pid: { default: null, parseHTML: (el) => el.getAttribute("data-pid"), renderHTML: (a) => (a.pid ? { "data-pid": a.pid } : {}) },
      // A cue that speaks at the same time as the one before: the two speeches sit side by side (Fountain «^»).
      ...(e === "character" && {
        dual: { default: false, parseHTML: (el) => el.getAttribute("data-dual") === "true", renderHTML: (a) => (a.dual ? { "data-dual": "true" } : {}) },
      }),
    }),
    parseHTML: () => [{ tag: `p[data-sp="${e}"]`, priority: 100 }],
    renderHTML: ({ HTMLAttributes }) => ["p", mergeAttributes(HTMLAttributes, { "data-sp": e, class: `sp-${e}` }), 0],
  }),
);

/** Revision colours in the order productions use them (WGA practice): white draft, then blue, pink… */
export const revisionColours = ["blue", "pink", "yellow", "green", "goldenrod", "buff", "salmon", "cherry"] as const;
export type RevisionColour = (typeof revisionColours)[number];

/** Text typed during a revision carries its colour, so exports can star the changed lines. */
export const RevisionMark = Mark.create({
  name: "revision",
  inclusive: true,
  addAttributes: () => ({ rev: { default: null, parseHTML: (el) => el.getAttribute("data-rev"), renderHTML: (a) => ({ "data-rev": a.rev }) } }),
  parseHTML: () => [{ tag: "span[data-rev]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { class: "sp-rev" }), 0],
});

export interface ScreenplayOptions {
  /** A second scene heading starts a new scene: the rest of the text moves there. */
  onSplit: ((html: string, heading: string) => void) | null;
  /** Character cues known to the project, already in capitals (e.g. "CATERINA"). */
  characters: () => string[];
  /** The revision in progress, if any: new text gets its colour. */
  revision: () => RevisionColour | null;
  /** Film, stage, monologue, radio or comic: which elements there are and how they follow each other. */
  format: () => ScriptFormat;
  /** The flow of a format of the writer's own (own.ts), when one is in use. */
  flow: () => Flow | null;
}

const HEADING = /^(INT|EST|EXT|I\/E|INT\.\/EST|INT\.\/EXT)\.\s/i;
const TRANSITION = /^[A-ZÀ-Ý ]{3,30}:$/;

export const Screenplay = Extension.create<ScreenplayOptions>({
  name: "screenplay",

  addOptions: () => ({ onSplit: null, characters: () => [], revision: () => null, format: () => "film", flow: () => null }),

  addExtensions: () => [...blocks, RevisionMark],

  addKeyboardShortcuts() {
    const flowNow = () => this.options.flow() ?? flows[this.options.format()];
    const current = () => {
      const { $from } = this.editor.state.selection;
      return { el: elementOf($from.parent.type.name), $from };
    };
    const cycle = (el: Element, by: number) => {
      const { tab } = flowNow();
      return nodeName(tab[(tab.indexOf(el) + by + tab.length) % tab.length]);
    };
    return {
      Enter: () => {
        const { el, $from } = current();
        if (!el) return false;
        const flow = flowNow();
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
          this.options.onSplit(html.replace(/(<p><\/p>)+$/, "") + `<p data-sp="${flow.next.heading}"></p>`, heading);
          return true;
        }

        const next = nodeName(flow.next[el] ?? flow.empty);
        // Enter on an empty element changes it instead of adding blank lines.
        if (!parent.textContent && el !== flow.empty) return this.editor.commands.setNode(nodeName(flow.empty));
        return this.editor.chain().splitBlock().setNode(next).run();
      },
      Tab: () => {
        const { el } = current();
        if (!el) return false;
        return this.editor.commands.setNode(cycle(el, 1));
      },
      "Shift-Tab": () => {
        const { el } = current();
        if (!el) return false;
        return this.editor.commands.setNode(cycle(el, -1));
      },
    };
  },

  addProseMirrorPlugins() {
    const revision = () => this.options.revision();
    const format = () => this.options.format();
    // Every screenplay paragraph gets an id, unique in the scene (Enter copies the attribute: renew it).
    const ids = new Plugin({
      appendTransaction: (trs, _old, state) => {
        if (!trs.some((t) => t.docChanged)) return null;
        const seen = new Set<string>();
        let tr = state.tr;
        let changed = false;
        state.doc.forEach((node, pos) => {
          if (!elementOf(node.type.name)) return;
          const pid = node.attrs.pid as string | null;
          if (pid && !seen.has(pid)) return void seen.add(pid);
          const fresh = newPid();
          seen.add(fresh);
          tr = tr.setNodeAttribute(pos, "pid", fresh);
          changed = true;
        });
        return changed ? tr : null;
      },
    });
    // During a revision, what is typed or pasted is marked with the revision's colour (not a scene just opened, nor an undo).
    const marks = new Plugin({
      appendTransaction: (trs, _old, state) => {
        const colour = revision();
        if (!colour || !trs.some((t) => t.docChanged) || trs.some((t) => t.getMeta("revision") || t.getMeta("preventUpdate") || t.getMeta("history$"))) return null;
        const type = state.schema.marks.revision;
        let tr = state.tr;
        let changed = false;
        for (const t of trs)
          t.steps.forEach((step, i) => {
            step.getMap().forEach((_a, _b, from, to) => {
              if (to <= from) return;
              // Map the inserted range through the later steps of this and the following transactions.
              let a = from, b = to;
              for (let k = i + 1; k < t.steps.length; k++) ({ a, b } = { a: t.steps[k].getMap().map(a, -1), b: t.steps[k].getMap().map(b, 1) });
              for (const later of trs.slice(trs.indexOf(t) + 1)) ({ a, b } = { a: later.mapping.map(a, -1), b: later.mapping.map(b, 1) });
              if (b > a) {
                tr = tr.addMark(a, Math.min(b, state.doc.content.size), type.create({ rev: colour }));
                changed = true;
              }
            });
          });
        return changed ? tr.setMeta("revision", true) : null;
      },
    });
    // Typing «INT. » or «EST. » turns an action line into a scene heading; «STACCO SU:» into a transition.
    return [
      ids,
      marks,
      new Plugin({
        appendTransaction: (trs, _old, state) => {
          if (format() !== "film" || this.options.flow() || !trs.some((t) => t.docChanged)) return null;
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
