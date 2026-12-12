// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { manuscriptDocx } from "./docx";
import { toEpub } from "./epub";
import { epubDefault, presets } from "./layout";
import { citedIn, parseHtml, withEndnotes, type ExportSource } from "./source";
import { toMarkdown } from "./text";
import { htmlToMarkdown, markdownToHtml } from "../project/format";

const html =
  '<p>La bora<sup data-note="Vento di nord-est, oltre 150 km/h."></sup> ferma la città, ' +
  '<span data-cite="K2">(Rossi 2020, 12)</span>.</p>' +
  '<p>Il faro<sup data-note="Rossi, Venti dell&#39;Adriatico, 12." data-cite="K1"></sup> è spento.</p>';

const src = (): ExportSource => ({
  title: "Venti",
  author: "Anna",
  language: "it",
  kind: "essay",
  chapters: [{ title: "Uno", depth: 0, scenes: [{ id: "s1", title: "s", paragraphs: parseHtml(html) }] }],
  storyboards: {},
  words: 20,
  references: {
    K1: { title: "Venti dell'Adriatico", citation: "Rossi, Venti, 12.", bib: "Rossi, Mario. Venti dell'Adriatico. Trieste: Lint, 2020." },
    K2: { title: "Bora", citation: "(Bianchi 2019)", bib: "Bianchi, Luca. 2019. Bora. Udine: Forum." },
  },
  cited: citedIn([html]),
  noteLabels: { notes: "Note", bibliography: "Bibliografia" },
});
const labels = { by: "di", aboutWords: () => "", charsAndCartelle: () => "" };

describe("notes and bibliography", () => {
  it("keeps notes and citations in the saved Markdown, as Pandoc notes", () => {
    const md = htmlToMarkdown(html);
    expect(md).toContain("La bora^[Vento di nord-est, oltre 150 km/h.]");
    const back = markdownToHtml(md);
    expect(back).toContain('data-note="Vento di nord-est, oltre 150 km/h."');
    expect(back).toContain('data-cite="K1"');
    expect(back).toContain('<span data-cite="K2">(Rossi 2020, 12)</span>');
  });

  it("numbers notes per chapter and puts them, then the bibliography, at the end", () => {
    const out = withEndnotes(src());
    const runs = out.chapters[0].scenes[0].paragraphs.flatMap((p) => p.runs);
    expect(runs.filter((r) => r.sup).map((r) => r.text)).toEqual(["1", "2"]);
    // The text after a note stays in the paragraph.
    expect(out.chapters[0].scenes[0].paragraphs.map((p) => p.runs.map((r) => r.text).join(""))).toEqual([
      "La bora1 ferma la città, (Rossi 2020, 12).",
      "Il faro2 è spento.",
    ]);
    const notes = out.chapters[0].scenes[1].paragraphs.map((p) => p.runs.map((r) => r.text).join(""));
    expect(notes).toEqual(["Note", "1. Vento di nord-est, oltre 150 km/h.", "2. Rossi, Venti dell'Adriatico, 12."]);
    const bib = out.chapters[1];
    expect(bib.title).toBe("Bibliografia");
    // Sorted, both the note citation and the in-text one.
    expect(bib.scenes[0].paragraphs.map((p) => p.runs[0].text)).toEqual([
      "Bianchi, Luca. 2019. Bora. Udine: Forum.",
      "Rossi, Mario. Venti dell'Adriatico. Trieste: Lint, 2020.",
    ]);
  });

  it("writes Word's own footnotes in DOCX", async () => {
    const blob = await manuscriptDocx(src(), presets.cartella, labels);
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const notes = strFromU8(files["word/footnotes.xml"]);
    expect(notes).toContain("Vento di nord-est, oltre 150 km/h.");
    expect(strFromU8(files["word/document.xml"])).toMatch(/w:footnoteReference w:id="1"/);
    expect(strFromU8(files["word/document.xml"])).toContain("Bibliografia");
  });

  it("links note numbers both ways in the EPUB", async () => {
    const files = unzipSync(await toEpub(src(), epubDefault, { contents: "", start: "Inizio", landmarks: "", titlePage: "", summary: "" }));
    const ch = Object.entries(files).find(([n, f]) => n.includes("ch-001") && strFromU8(f).includes("noteref"));
    expect(ch).toBeTruthy();
    const x = strFromU8(ch![1]);
    expect(x).toContain('<sup><a epub:type="noteref" role="doc-noteref" id="to-note-1-1" href="#note-1-1">1</a></sup>');
    expect(x).toContain('<p class="note" id="note-1-1"><a role="doc-backlink" href="#to-note-1-1">1. </a>');
  });

  it("closes the Markdown export with the bibliography", () => {
    expect(toMarkdown(src(), { s1: html })).toMatch(/## Bibliografia\n\nBianchi, Luca/);
  });
});
