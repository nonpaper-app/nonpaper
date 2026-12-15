// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { describe, expect, it } from "vitest";
import { layoutScript, type ScriptLabels } from "../export/scriptLayout";
import { chaptersOf, type ExportSource } from "../export/source";
import { Screenplay } from "./elements";
import { blankScene, flows, scriptFormats } from "./formats";
import { ownCss, ownFile, ownFlow, ownIn, readOwn, startOwn, withElements, type OwnScript } from "./own";

const mine = (): OwnScript => {
  const s = startOwn("film", "Mio", "own-1");
  s.elements.heading = { ...s.elements.heading!, prefix: "Scena #. ", name: "Titolo" };
  s.elements.character = { ...s.elements.character!, left: 0, align: "right", next: "action" };
  return s;
};
const labels = { contd: "SEGUE", writtenBy: "di", cast: "Personaggi", sound: "Suono", music: "Musica", panel: "Vignetta", page: "Tavola", panels: String, duration: String } as unknown as ScriptLabels;
const src = (own: OwnScript, html: string): ExportSource => ({
  title: "Prova", author: "A", language: "it", kind: "screenplay", ownScript: own, storyboards: {}, words: 0,
  chapters: chaptersOf([{ id: "a", kind: "scene", title: "A" }, { id: "b", kind: "scene", title: "B" }], { a: html, b: html }),
});
const page = '<p data-sp="heading">Int. casa</p><p data-sp="character">Ada</p><p data-sp="parenthetical">(piano)</p><p data-sp="dialogue">Vieni.</p>';

describe("the writer's own script formats", () => {
  it("starts from a built-in one with the same Enter and Tab", () => {
    for (const f of scriptFormats) {
      const flow = ownFlow(startOwn(f, "x"));
      expect(flow.elements).toEqual(flows[f].elements);
      expect(flow.first).toBe(flows[f].first);
      for (const e of flow.elements) expect(flow.elements, `${f} ${e}`).toContain(flow.next[e]);
    }
  });
  it("decides what Enter and Tab do in the editor", () => {
    const own = mine();
    const editor = new Editor({
      extensions: [StarterKit.configure({ trailingNode: false }), Screenplay.configure({ format: () => "film", flow: () => ownFlow(own) })],
      content: '<p data-sp="character">Ada</p>',
    });
    editor.commands.focus("end");
    editor.view.someProp("handleKeyDown", (f) => f(editor.view, new KeyboardEvent("keydown", { key: "Enter" })));
    expect(editor.getHTML()).toMatch(/data-sp="character".*data-sp="action"/);
    expect(blankScene(ownFlow({ ...own, first: "dialogue" }))).toBe('<p data-sp="dialogue"></p>');
    editor.destroy();
  });
  it("leaves no Enter to an element that was removed", () => {
    const s = withElements(mine(), ["heading", "dialogue"]);
    for (const e of s.order) expect(s.order).toContain(s.elements[e]!.next);
    expect(s.order).toContain(s.empty);
  });
  it("travels as a file; one made by hand is read within bounds", () => {
    const own = mine();
    expect(readOwn(ownFile(own))).toEqual(readOwn(own));
    const wild = readOwn({ ...own, order: ["heading", "panel", "x", "heading"], elements: { heading: { left: 900, right: 70, before: -3, align: "top", next: "panel", prefix: 4 } } })!;
    expect(wild.order).toEqual(["heading"]);
    expect(wild.elements.heading).toMatchObject({ left: 80, right: 0, before: 0, align: "left", next: "heading" });
    expect(readOwn("{}")).toBeNull();
    expect(readOwn({ name: "x", base: "opera" })).toBeNull();
    expect(ownIn({ ownScripts: [own], ownScript: "altro" })).toBeUndefined();
  });
  it("cannot break out of the style sheet", () => {
    const own = mine();
    own.elements.heading!.prefix = '"}</style><b>\\';
    const css = ownCss(own);
    expect(css).not.toContain("</style");
    expect(css).toContain('"\\"} /style> b>\\\\"');
  });
  it("is drawn in the exports: prefix and number, capitals, brackets, indents, (CONT'D)", () => {
    const out = layoutScript(src(mine(), page), "a4", labels);
    const text = out.blocks.map((b) => b.cells.flatMap((c) => c.runs.map((r) => r.text)).join(""));
    expect(text).toEqual(["SCENA 1. INT. CASA", "ADA", "(piano)", "Vieni.", "SCENA 1. INT. CASA", "ADA", "(piano)", "Vieni."]);
    expect(out.blocks[1].align).toBe("right");
    expect(out.blocks[3].contd?.cells[0].runs.map((r) => r.text).join("")).toBe("ADA (SEGUE)");
    expect(out.blocks[3].cells[0].x).toBeGreaterThan(0);
  });
});
