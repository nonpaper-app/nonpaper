import { Extension } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    paragraphFormat: {
      /** Line spacing of the selected paragraphs, as a multiple of the font size ("1.5"). */
      setLeading: (value: string) => ReturnType;
      unsetLeading: () => ReturnType;
      /** Space after the selected paragraphs, in em ("0.6"). */
      setSpaceAfter: (value: string) => ReturnType;
      unsetSpaceAfter: () => ReturnType;
      /** Indents of the selected paragraphs, in centimetres; null: back to the style's. */
      setIndents: (indents: { indentLeft?: number | null; indentRight?: number | null; firstLine?: number | null }) => ReturnType;
      /** Tab stops of the selected paragraphs. */
      setTabStops: (stops: TabStop[]) => ReturnType;
      /** The paragraph after the cursor starts a new page (or no longer does). */
      insertPageBreak: () => ReturnType;
    };
  }
}

const TYPES = ["paragraph", "heading"];

export type TabKind = "left" | "center" | "right";
export interface TabStop {
  /** Centimetres from the left edge of the text. */
  at: number;
  kind: TabKind;
}
const KIND: Record<string, TabKind> = { "": "left", c: "center", r: "right" };
/** "2 5.5c 12r": a centred stop at 5.5 cm, a right one at 12. */
export const readTabs = (s: string | null | undefined): TabStop[] =>
  (s ?? "")
    .split(/\s+/)
    .flatMap((w) => {
      const m = /^(\d+(?:\.\d+)?)([cr]?)$/.exec(w);
      return m ? [{ at: Number(m[1]), kind: KIND[m[2]] }] : [];
    })
    .sort((a, b) => a.at - b.at);
export const writeTabs = (stops: TabStop[]) =>
  [...stops]
    .sort((a, b) => a.at - b.at)
    .map((s) => `${round(s.at)}${s.kind === "left" ? "" : s.kind[0]}`)
    .join(" ") || null;

const round = (n: number) => Math.round(n * 100) / 100;
const UNIT: Record<string, number> = { cm: 1, mm: 0.1, in: 2.54, pt: 2.54 / 72, px: 2.54 / 96 };
/** A CSS length in centimetres; null for what depends on the type size (em) or is not a length. */
export function toCm(v: string | null | undefined): number | null {
  const m = /^(-?[\d.]+)(cm|mm|in|pt|px)?$/.exec((v ?? "").trim());
  return m && (m[2] || Number(m[1]) === 0) ? round(Number(m[1]) * (UNIT[m[2] ?? "cm"] ?? 1)) : null;
}

const setAttrs = (values: Record<string, unknown>) =>
  // A command over every paragraph and heading in the selection.
  ({ tr, state }: { tr: Transaction; state: EditorState }) => {
    const { from, to } = state.selection;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (TYPES.includes(node.type.name)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...values });
    });
    return true;
  };

/** An indent kept in centimetres on the paragraph, as a CSS declaration. */
const indent = (css: string) => ({
  default: null,
  parseHTML: (el: HTMLElement) => toCm(el.style.getPropertyValue(css)),
});

/**
 * Paragraph formatting as in a word processor: line spacing, space after, indents, tab stops, a page break before.
 * Kept on the paragraph as an inline style (and data-tabs), so Markdown files hold it as HTML (see project/format.ts).
 */
export const ParagraphFormat = Extension.create({
  name: "paragraphFormat",
  addGlobalAttributes() {
    return [
      {
        types: TYPES,
        attributes: {
          leading: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (a) => (a.leading ? { style: `line-height: ${a.leading}` } : {}),
          },
          spaceAfter: {
            default: null,
            parseHTML: (el) => el.style.marginBottom || null,
            renderHTML: (a) => (a.spaceAfter ? { style: `margin-bottom: ${a.spaceAfter}` } : {}),
          },
          indentLeft: { ...indent("margin-left"), renderHTML: (a) => (a.indentLeft != null ? { style: `margin-left: ${a.indentLeft}cm` } : {}) },
          indentRight: { ...indent("margin-right"), renderHTML: (a) => (a.indentRight != null ? { style: `margin-right: ${a.indentRight}cm` } : {}) },
          firstLine: { ...indent("text-indent"), renderHTML: (a) => (a.firstLine != null ? { style: `text-indent: ${a.firstLine}cm` } : {}) },
          pageBreak: {
            default: null,
            // Enter at the end of such a paragraph starts an ordinary one.
            keepOnSplit: false,
            parseHTML: (el) => /break-before:\s*(page|always)/.test(el.getAttribute("style") ?? "") || null,
            renderHTML: (a) => (a.pageBreak ? { style: "break-before: page" } : {}),
          },
          tabs: {
            default: null,
            parseHTML: (el) => writeTabs(readTabs(el.getAttribute("data-tabs"))),
            renderHTML: (a) => (a.tabs ? { "data-tabs": a.tabs } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setLeading: (value) => setAttrs({ leading: value }),
      unsetLeading: () => setAttrs({ leading: null }),
      setSpaceAfter: (value) => setAttrs({ spaceAfter: value }),
      unsetSpaceAfter: () => setAttrs({ spaceAfter: null }),
      setIndents: (indents) => setAttrs(indents),
      setTabStops: (stops) => setAttrs({ tabs: writeTabs(stops) }),
      insertPageBreak:
        () =>
        ({ tr, state, chain }) => {
          const { $from } = state.selection;
          if (!TYPES.includes($from.parent.type.name) || $from.depth !== 1) return false;
          // At the start of a paragraph the break goes on it, or comes off; elsewhere the paragraph is cut.
          if ($from.parentOffset === 0 && state.selection.empty) {
            tr.setNodeMarkup($from.before(), undefined, { ...$from.parent.attrs, pageBreak: $from.parent.attrs.pageBreak ? null : true });
            return true;
          }
          return chain()
            .splitBlock()
            .command(({ tr: t }) => {
              const at = t.selection.$from;
              t.setNodeMarkup(at.before(), undefined, { ...at.parent.attrs, pageBreak: true });
              return true;
            })
            .run();
        },
    };
  },
});
