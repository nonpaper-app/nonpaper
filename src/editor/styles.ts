import { Extension, Mark, mergeAttributes, type Editor } from "@tiptap/core";

/**
 * Typographic styles, as in a word processor or Scrivener: named looks for paragraphs and for words.
 * Change a style and every paragraph that uses it changes. They belong to the project (project.json,
 * settings.styles) and travel to the exports: Word gets real styles, EPUB CSS classes, PDF the same look.
 *
 * Five paragraph styles are built in and tied to the text's structure, so exports and screen readers
 * know a heading from a quotation: body (<p>), h1 (<h2>), h2 (<h3>), h3 (<h4>), quote (<blockquote>).
 * (<h1> is the scene's title, above the text.) Every other style is the writer's: a paragraph with
 * data-style="id", or words in <span data-cstyle="id">.
 */
export interface TypeStyle {
  id: string;
  /** Empty for a built-in style that keeps its translated name. */
  name: string;
  kind: "paragraph" | "character";
  font?: string;
  /** Points, as in Word. */
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  caps?: "upper" | "small";
  align?: "left" | "center" | "right" | "justify";
  /** Line spacing, a multiple of the size (1.5). */
  leading?: number;
  /** Points. */
  spaceBefore?: number;
  spaceAfter?: number;
  /** First-line indent, in em; 0 for none. */
  indent?: number;
  /** Left and right inset of the whole paragraph, in em. */
  inset?: number;
}

export const BUILT_IN = ["body", "h1", "h2", "h3", "quote"] as const;
export type BuiltIn = (typeof BUILT_IN)[number];
export const isBuiltIn = (id: string): id is BuiltIn => (BUILT_IN as readonly string[]).includes(id);

/** The styles a new project starts with; names of the writer's styles come translated from the caller. */
export function defaultStyles(names: (key: string) => string): TypeStyle[] {
  return [
    { id: "body", name: "", kind: "paragraph" },
    { id: "h1", name: "", kind: "paragraph", bold: true, size: 17, spaceBefore: 18, spaceAfter: 6, indent: 0 },
    { id: "h2", name: "", kind: "paragraph", bold: true, size: 14, spaceBefore: 12, spaceAfter: 4, indent: 0 },
    { id: "h3", name: "", kind: "paragraph", italic: true, size: 13, spaceBefore: 10, spaceAfter: 2, indent: 0 },
    { id: "quote", name: "", kind: "paragraph", inset: 1.6, indent: 0, spaceBefore: 6, spaceAfter: 6 },
    { id: "epigraph", name: names("epigraph"), kind: "paragraph", italic: true, align: "right", size: 12, indent: 0, inset: 3, spaceAfter: 12 },
    { id: "letter", name: names("letter"), kind: "paragraph", italic: true, inset: 1.6, indent: 0, spaceBefore: 4, spaceAfter: 4 },
    { id: "centered", name: names("centered"), kind: "paragraph", align: "center", indent: 0 },
    { id: "caption", name: names("caption"), kind: "paragraph", size: 11, italic: true, align: "center", indent: 0, spaceAfter: 10 },
    { id: "thought", name: names("thought"), kind: "character", italic: true },
    { id: "smallcaps", name: names("smallcaps"), kind: "character", caps: "small" },
  ];
}

/** What a style's paragraphs are in the editor's HTML. */
const selectorOf = (s: TypeStyle) => {
  const root = ".manuscript .ProseMirror";
  if (s.kind === "character") return `${root} span[data-cstyle="${cssId(s.id)}"]`;
  switch (s.id) {
    case "body":
      return `${root} p`;
    case "h1":
      return `${root} h2`;
    case "h2":
      return `${root} h3`;
    case "h3":
      return `${root} h4`;
    case "quote":
      return `${root} blockquote p`;
    default:
      return `${root} p[data-style="${cssId(s.id)}"]`;
  }
};
const cssId = (id: string) => id.replace(/[^\w-]/g, "");
const fontStack = (f: string) => (/^["']|,/.test(f) ? f : `"${f.replace(/"/g, "")}"`);
const pt = (n: number) => `${((n * 4) / 3).toFixed(2)}px`;

/** CSS declarations of a style. Sizes follow the app's text size setting (--book-scale). */
export function styleDeclarations(s: TypeStyle): string[] {
  const d: string[] = [];
  if (s.font) d.push(`font-family: ${fontStack(s.font)}, var(--font-book)`);
  if (s.size) d.push(`font-size: calc(${pt(s.size)} * var(--book-scale, 1))`);
  if (s.bold !== undefined) d.push(`font-weight: ${s.bold ? 700 : 400}`);
  if (s.italic !== undefined) d.push(`font-style: ${s.italic ? "italic" : "normal"}`);
  if (s.underline) d.push("text-decoration: underline");
  if (s.color) d.push(`color: ${s.color}`);
  if (s.caps === "upper") d.push("text-transform: uppercase", "letter-spacing: 0.04em");
  if (s.caps === "small") d.push("font-variant-caps: all-small-caps", "letter-spacing: 0.03em");
  if (s.kind === "paragraph") {
    if (s.align) d.push(`text-align: ${s.align}`);
    if (s.leading) d.push(`line-height: ${s.leading}`);
    if (s.spaceBefore !== undefined) d.push(`margin-top: ${pt(s.spaceBefore)}`);
    if (s.spaceAfter !== undefined) d.push(`margin-bottom: ${pt(s.spaceAfter)}`);
    if (s.indent !== undefined) d.push(`text-indent: ${s.indent}em`);
    if (s.inset) d.push(`margin-left: ${s.inset}em`, `margin-right: ${s.inset}em`);
  }
  return d;
}

/** The style sheet for the page; later rules (the writer's styles) win over the built-in ones. */
export const stylesCss = (styles: TypeStyle[]) =>
  styles
    .map((s) => {
      const d = styleDeclarations(s);
      return d.length ? `${selectorOf(s)} { ${d.join("; ")}; }` : "";
    })
    .filter(Boolean)
    .join("\n");

/* ---------- In the editor ---------- */

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    typeStyles: {
      /** A paragraph style of the writer's on the selected paragraphs (null: back to body text). */
      setParagraphStyleId: (id: string | null) => ReturnType;
    };
    charStyle: {
      setCharStyle: (id: string) => ReturnType;
      unsetCharStyle: () => ReturnType;
    };
  }
}

/** data-style on paragraphs: the writer's paragraph styles. */
export const ParagraphStyles = Extension.create({
  name: "typeStyles",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          styleId: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-style"),
            renderHTML: (a) => (a.styleId ? { "data-style": a.styleId } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setParagraphStyleId:
        (id) =>
        ({ tr, state }) => {
          const { from, to } = state.selection;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (node.type.name === "paragraph") tr.setNodeMarkup(pos, undefined, { ...node.attrs, styleId: id });
          });
          return true;
        },
    };
  },
});

/** The writer's character styles, on words. */
export const CharStyle = Mark.create({
  name: "charStyle",
  priority: 90,
  addAttributes() {
    return { id: { default: null, parseHTML: (el) => el.getAttribute("data-cstyle"), renderHTML: (a) => ({ "data-cstyle": a.id }) } };
  },
  parseHTML() {
    return [{ tag: "span[data-cstyle]", priority: 90 }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
  addCommands() {
    return {
      setCharStyle:
        (id) =>
        ({ commands }) =>
          commands.setMark(this.name, { id }),
      unsetCharStyle:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

/** The paragraph style at the cursor. */
export function paragraphStyleAt(editor: Editor): string {
  if (editor.isActive("blockquote")) return "quote";
  if (editor.isActive("heading", { level: 2 })) return "h1";
  if (editor.isActive("heading", { level: 3 })) return "h2";
  if (editor.isActive("heading", { level: 4 })) return "h3";
  return (editor.getAttributes("paragraph").styleId as string | null) ?? "body";
}

/** Applies a paragraph style: built-in ones change the paragraph's kind, the writer's set data-style. */
export function applyParagraphStyle(editor: Editor, id: string) {
  const c = editor.chain().focus();
  if (editor.isActive("blockquote") && id !== "quote") c.lift("blockquote");
  if (id === "h1") c.setHeading({ level: 2 });
  else if (id === "h2") c.setHeading({ level: 3 });
  else if (id === "h3") c.setHeading({ level: 4 });
  else {
    c.setParagraph().setParagraphStyleId(isBuiltIn(id) ? null : id);
    if (id === "quote" && !editor.isActive("blockquote")) c.setBlockquote();
  }
  c.run();
}

/** A new style taken from the formatting at the cursor ("new style from selection", as in Word). */
export function styleFromSelection(editor: Editor, id: string, name: string, kind: TypeStyle["kind"]): TypeStyle {
  const ts = editor.getAttributes("textStyle");
  const p = editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph");
  const size = typeof ts.fontSize === "string" ? parseFloat(ts.fontSize) : undefined;
  const s: TypeStyle = { id, name, kind };
  if (ts.fontFamily) s.font = String(ts.fontFamily).replace(/^["']|["']$/g, "");
  if (size) s.size = ts.fontSize.endsWith("px") ? Math.round(size * 0.75) : size;
  if (ts.color) s.color = ts.color;
  if (editor.isActive("bold")) s.bold = true;
  if (editor.isActive("italic")) s.italic = true;
  if (editor.isActive("underline")) s.underline = true;
  if (kind === "paragraph") {
    if (p.textAlign && p.textAlign !== "left") s.align = p.textAlign;
    if (p.leading) s.leading = parseFloat(p.leading);
  }
  return s;
}
