// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { afterEach, describe, expect, it } from "vitest";
import { htmlToMarkdown, markdownToHtml } from "../project/format";
import { forBook } from "./comments";
import { complete, wordsOf } from "./completion";
import { copyFormat, insertPlain, pasteFormat } from "./formatClipboard";
import { pageRatio, paginate, type Piece } from "./pageView";
import { ParagraphFormat, readTabs, toCm, writeTabs } from "./paragraphFormat";
import { nextStop } from "./tabs";
import { curlyEdits, spaceEdits, straightEdits, tidy } from "./tidy";
import { EditorTools } from "./tools";

let open: Editor | undefined;
const make = (content: string) =>
  (open = new Editor({ extensions: [StarterKit.configure({ trailingNode: false }), TextAlign.configure({ types: ["paragraph", "heading"] }), ParagraphFormat, EditorTools], content }));
afterEach(() => open?.destroy());

const apply = (text: string, edits: { from: number; to: number; text: string }[]) => edits.reduceRight((s, e) => s.slice(0, e.from) + e.text + s.slice(e.to), text);

describe("indents, tabs and page breaks", () => {
  it("reads and writes tab stops, and lengths in centimetres", () => {
    expect(readTabs("12r 2 5.5c x")).toEqual([{ at: 2, kind: "left" }, { at: 5.5, kind: "center" }, { at: 12, kind: "right" }]);
    expect(writeTabs([{ at: 12, kind: "right" }, { at: 2, kind: "left" }])).toBe("2 12r");
    expect(toCm("36pt")).toBe(1.27);
    expect(toCm("2em")).toBeNull();
    expect(nextStop(3, "2 5.5c")).toEqual({ at: 5.5, kind: "center" });
    expect(nextStop(1.3, null).at).toBe(2.5);
  });

  it("keeps them through the .non Markdown", () => {
    const e = make("<p>Nome</p><p>Dopo</p>");
    e.chain().setTextSelection(3).setIndents({ indentLeft: 1.5, firstLine: -0.5, indentRight: 2 }).setTabStops([{ at: 8, kind: "right" }]).insertContent({ type: "tab" }).run();
    e.chain().setTextSelection(e.state.doc.content.size - 1 - "Dopo".length).insertPageBreak().run();
    const html = e.getHTML();
    expect(html).toContain("break-before: page");
    const md = htmlToMarkdown(html);
    expect(md).toContain("&#9;");
    e.commands.setContent(markdownToHtml(md));
    expect(e.getHTML()).toBe(html);
    // Twice is the same as once.
    expect(htmlToMarkdown(e.getHTML())).toBe(md);
  });

  it("keeps a tab in a plain paragraph and an empty page", () => {
    const e = make('<p>a<span data-tab="">\t</span>b <strong>c</strong></p><p style="break-before: page"></p>');
    const back = markdownToHtml(htmlToMarkdown(e.getHTML()));
    const html = e.getHTML();
    e.commands.setContent(back);
    expect(e.getHTML()).toBe(html);
    expect(e.getText()).toContain("a\tb c");
  });

  it("cuts the paragraph for a page break, and takes it off again", () => {
    const e = make("<p>primadopo</p>");
    e.chain().setTextSelection(6).insertPageBreak().run();
    expect(e.getHTML()).toBe('<p>prima</p><p style="break-before: page;">dopo</p>');
    e.commands.insertPageBreak();
    expect(e.getHTML()).toBe("<p>prima</p><p>dopo</p>");
  });
});

describe("copied formatting and plain paste", () => {
  it("gives words the look of other words, and paragraphs theirs", () => {
    const e = make('<p style="text-align: center"><strong>forte</strong></p><p>una riga</p>');
    e.commands.setTextSelection({ from: 1, to: 6 });
    copyFormat(e);
    e.commands.setTextSelection({ from: 8, to: 11 });
    pasteFormat(e);
    expect(e.getHTML()).toContain("<p><strong>una</strong> riga</p>");
    e.commands.setTextSelection({ from: 8, to: 16 });
    pasteFormat(e);
    expect(e.getHTML()).toContain('<p style="text-align: center;"><strong>una riga</strong></p>');
  });

  it("pastes lines as paragraphs like the one at the cursor", () => {
    const e = make('<p style="text-align: center">ab</p>');
    e.commands.setTextSelection(2);
    insertPlain(e.view, "uno\r\ndue");
    expect(e.state.doc.childCount).toBe(2);
    expect(e.state.doc.textBetween(0, e.state.doc.content.size, "|")).toBe("auno|dueb");
    expect(e.state.doc.lastChild!.attrs.textAlign).toBe("center");
  });
});

describe("tidying", () => {
  it("removes extra spaces only", () => {
    expect(apply("  Uno  due , tre .  Quattro ", spaceEdits("  Uno  due , tre .  Quattro "))).toBe("Uno due, tre. Quattro");
    expect(spaceEdits("Va bene così: sì.")).toEqual([]);
  });
  it("curls quotes by language and straightens them back", () => {
    const it_ = `"L'ora", disse... "è nel '900"`;
    expect(apply(it_, curlyEdits(it_, "it"))).toBe("«L’ora», disse… «è nel ’900»");
    const en = `"It's 'fine'," she said`;
    expect(apply(en, curlyEdits(en, "en"))).toBe("“It’s ‘fine’,” she said");
    expect(apply("«L’ora»…", straightEdits("«L’ora»…"))).toBe(`"L'ora"...`);
  });
  it("works on the selection or the whole text, in one undoable step, keeping the formatting", () => {
    const e = make("<p>a <strong>bc</strong></p><p></p><p>de</p>");
    // Typed in: double spaces in HTML are gathered when it is read.
    for (const [at, s] of [[10, "  "], [4, "  "], [2, " "]] as const) e.view.dispatch(e.state.tr.insertText(s, at));
    const html = e.getHTML();
    expect(html).toBe("<p>a  <strong>b  c</strong></p><p></p><p>d  e</p>");
    e.commands.setTextSelection(1);
    expect(tidy(e, "spaces")).toBe(3);
    expect(e.getHTML()).toBe("<p>a <strong>b c</strong></p><p></p><p>d e</p>");
    e.commands.undo();
    expect(e.getHTML()).toBe(html);
    tidy(e, "empty");
    expect(e.state.doc.childCount).toBe(2);
  });
});

describe("completion", () => {
  it("offers the rest of a name after three letters, in the middle of no word", () => {
    const words = wordsOf(["Caterina Vidali", "Molo Audace", "Sacchetta\nMuggia"]);
    expect(words).toEqual(["Caterina", "Vidali", "Audace", "Sacchetta", "Muggia"]);
    expect(complete("e Cat", "", words)).toBe("erina");
    expect(complete("l'Aud", " poi", words)).toBe("ace");
    expect(complete("Ca", "", words)).toBeNull();
    expect(complete("Cat", "to", words)).toBeNull();
  });
});

describe("page view", () => {
  const para = (pos: number, top: number, lines: number): Piece => ({
    pos, top, bottom: top + lines * 10,
    cut: (y) => {
      const n = Math.floor((y - top) / 10);
      return n <= 0 ? { pos, top } : { pos: pos + n, top: top + n * 10 };
    },
  });
  it("cuts between lines, before what does not fit and at page breaks", () => {
    expect(paginate([para(0, 0, 12)], 50)).toEqual([{ pos: 5, room: 0 }, { pos: 10, room: 0 }]);
    const picture: Piece = { pos: 9, top: 30, bottom: 60 };
    expect(paginate([para(0, 0, 3), picture], 50)).toEqual([{ pos: 9, room: 20 }]);
    expect(paginate([para(0, 0, 2), { ...para(50, 20, 1), forced: true }], 50)).toEqual([{ pos: 50, room: 30 }]);
    // Taller than a page and in one piece: no endless loop.
    expect(paginate([{ pos: 0, top: 0, bottom: 500 }, para(9, 500, 1)], 50)).toEqual([{ pos: 9, room: 0 }]);
  });
  it("takes the proportions of the book", () => {
    expect(pageRatio({ page: { width: 140, height: 210 }, margins: { top: 20, bottom: 20, inner: 20, outer: 20 } })).toBeCloseTo(1.7);
  });
});

describe("revision colours in prose", () => {
  it("stay in the project and never reach the book", () => {
    const html = '<p>Prima <span data-rev="blue" class="sp-rev">nuovo</span>.</p>';
    expect(htmlToMarkdown(html)).toBe('Prima <span data-rev="blue">nuovo</span>.\n');
    expect(forBook(html)).toBe("<p>Prima nuovo.</p>");
  });
});
