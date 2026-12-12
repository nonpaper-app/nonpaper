import { describe, expect, it } from "vitest";
import { layoutScreenplay, pageRevision } from "./screenplayPdf";
import type { Fonts } from "./pdf";
import type { ExportSource, Paragraph } from "./source";

// Courier: every character 0.6 em wide, so a stub measures exactly like the real font.
const courier = { widthOfTextAtSize: (s: string, size: number) => s.length * 0.6 * size } as unknown as Fonts["regular"];
const fonts: Fonts = { regular: courier, italic: courier, bold: courier, boldItalic: courier };
const labels = { writtenBy: "di", more: "SEGUE", contd: "CONT.", omitted: "OMESSA" };

const scene = (id: string, paragraphs: Paragraph[]) => ({ id, title: id, paragraphs });
const src = (scenes: ReturnType<typeof scene>[]): ExportSource => ({
  title: "T",
  author: "",
  language: "it",
  kind: "screenplay",
  chapters: [{ title: "", depth: 0, scenes }],
  storyboards: {},
  words: 0,
});
const action = (pid: string, words = 10): Paragraph => ({ el: "action", pid, runs: [{ text: Array(words).fill("parola").join(" ") }] });

describe("screenplay layout", () => {
  it("sets a dual speech beside the one before it", () => {
    const pages = layoutScreenplay(
      src([
        scene("s1", [
          { el: "heading", pid: "h", runs: [{ text: "EST. MOLO - NOTTE" }] },
          { el: "character", pid: "c1", runs: [{ text: "Caterina" }] },
          { el: "dialogue", pid: "d1", runs: [{ text: "Si è spenta." }] },
          { el: "character", pid: "c2", dual: true, runs: [{ text: "Bruno" }] },
          { el: "dialogue", pid: "d2", runs: [{ text: "Si è spenta." }] },
        ]),
      ]),
      { paper: "letter", labels },
      fonts,
    );
    const rows = pages[0].rows.filter((r) => r.parts.length === 2);
    expect(rows).toHaveLength(2); // cue row and dialogue row, two columns each
    expect(rows[0].parts.map((p) => p.line[0].text)).toEqual(["CATERINA", "BRUNO"]);
    expect(rows[0].parts[1].x).toBeGreaterThan(rows[0].parts[0].x);
  });

  it("keeps locked page numbers: new text overflows into A pages, an emptied page is omitted", () => {
    const one = scene("s1", [action("a1", 700)]);
    const two = scene("s2", [action("b1", 20)]);
    const lock = { date: "2026-12-12", paper: "letter" as const, scenes: ["s1", "s2", "s3"], pages: [{ label: "1", pids: ["h:s1", "a1"] }, { label: "2", pids: ["h:s2", "b1"] }, { label: "3", pids: ["h:s3", "gone"] }] };
    const pages = layoutScreenplay(src([one, two]), { paper: "letter", labels, production: { lock } }, fonts);
    expect(pages.map((p) => p.label)).toEqual(["1", "1A", "2", "3"]);
    expect(pages[3].omitted).toBe(true);
    expect(pages[2].rows.some((r) => r.sceneNo === "2")).toBe(true);
  });

  it("finds the newest revision colour on a page", () => {
    const pages = layoutScreenplay(src([scene("s1", [{ el: "action", pid: "x", runs: [{ text: "Prima " }, { text: "dopo", rev: "pink" }, { text: " e", rev: "blue" }] }])]), { paper: "letter", labels }, fonts);
    expect(pageRevision(pages[0])).toBe("pink");
  });
});
