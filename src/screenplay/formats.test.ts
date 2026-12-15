// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { scriptSamples } from "../data/sampleScreenplay";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { elements, Screenplay } from "./elements";
import { blankScene, flows, panelCount, scriptFormats, spokenMinutes, type ScriptFormat } from "./formats";
import { fountainToHtml, htmlToFountain } from "./fountain";

const p = (el: string, t: string) => `<p data-sp="${el}">${t}</p>`;

describe("script formats", () => {
  it("Enter and Tab only lead to elements the format offers", () => {
    for (const f of scriptFormats) {
      const flow = flows[f];
      const offered = new Set(flow.elements);
      for (const e of [...Object.values(flow.next), ...flow.tab, flow.empty, flow.first]) expect(offered.has(e)).toBe(true);
      expect(new Set(flow.tab)).toEqual(offered);
      for (const e of flow.elements) expect(flow.next[e]).toBeTruthy();
    }
    expect(flows.film.elements).not.toContain("panel");
    expect(elements).toContain("panel");
  });

  it("goes to Fountain and back, for every sample", () => {
    for (const [f, s] of Object.entries(scriptSamples))
      for (const html of Object.values(s.docs)) expect(fountainToHtml(htmlToFountain(html, f as "stage"), f as "stage")).toBe(html.replace(/"(?![^<]*>)/g, "&quot;"));
  });

  it("keeps empty panels, and text that looks like a mark", () => {
    const comic = p("heading", "PAGINA 1") + p("panel", "") + p("character", "SFX") + p("dialogue", "TOC") + p("panel", "") + p("action", "### non una vignetta".replace("### ", "#"));
    expect(htmlToFountain(comic, "comic")).toContain("\n###\n");
    expect(fountainToHtml(htmlToFountain(comic, "comic"), "comic")).toBe(comic);
    const mono = p("dialogue", "(Questo lo dice.)") + p("dialogue", "... e poi?") + p("dialogue", "@casa") + p("dialogue", "TUTTO MAIUSCOLO") + p("dialogue", "E poi basta.");
    expect(fountainToHtml(htmlToFountain(mono, "monologue"), "monologue")).toBe(mono);
  });

  it("a Fountain section in a film is not a panel", () => {
    expect(fountainToHtml("### Atto\n")).toBe(p("action", "### Atto"));
  });

  it("times the words spoken, not the directions, and counts panels", () => {
    const html = p("heading", "Uno due tre") + p("dialogue", Array(130).fill("parola").join(" ")) + p("parenthetical", "pausa");
    expect(spokenMinutes(html)).toBeCloseTo(1 + 2 / 60);
    expect(panelCount(p("panel", "") + p("panel", "x"))).toBe(2);
  });

  it("writes a whole exchange with Enter alone, each format in its own order", () => {
    const write = (format: ScriptFormat, lines: string[]) => {
      const editor = new Editor({ extensions: [StarterKit.configure({ trailingNode: false }), Screenplay.configure({ format: () => format })], content: blankScene(format) });
      lines.forEach((line, i) => {
        if (i) editor.view.someProp("handleKeyDown", (f) => f(editor.view, new KeyboardEvent("keydown", { key: "Enter" })));
        if (line) editor.commands.insertContent(line);
      });
      const out: string[] = [];
      editor.state.doc.forEach((n) => void out.push(`${n.type.name.slice(3)}:${n.textContent}`));
      editor.destroy();
      return out;
    };
    expect(write("stage", ["SCENA 1", "Buio in sala.", "ANNA", "Chi è?", "BRUNO", "Io."])).toEqual(["heading:SCENA 1", "action:Buio in sala.", "character:ANNA", "dialogue:Chi è?", "character:BRUNO", "dialogue:Io."]);
    // An empty name after a balloon becomes the next panel.
    expect(write("comic", ["PAGINA 1", "Il molo.", "ANNA", "Chi è?", "", "Il faro."])).toEqual(["heading:PAGINA 1", "panel:Il molo.", "character:ANNA", "dialogue:Chi è?", "panel:Il faro."]);
    expect(write("monologue", ["Uno.", "Due."])).toEqual(["dialogue:Uno.", "dialogue:Due."]);
    expect(write("film", ["EST. MOLO", "Vento.", "Buio."])).toEqual(["heading:EST. MOLO", "action:Vento.", "action:Buio."]);
  });
});
