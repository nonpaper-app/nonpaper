import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type ISectionOptions,
} from "docx";
import { allScenes, plain, type ExportSource, type Paragraph as SourceParagraph } from "./source";
import { sceneNumbers, type Production } from "../screenplay/production";
import type { Paper } from "./pdf";

/**
 * The screenplay as a Word document, in the same industry layout as the PDF: Courier 12 pt, 6 lines
 * an inch, 1.5 in left margin, cues 3.7 in from the paper's edge, dialogue 2.5 in, page numbers top
 * right from page 2. Dual dialogue sits in a two-column table without borders. Revision stars and
 * locked page numbers stay in the PDF: Word repaginates on its own.
 */

const TW = 1440; // twips an inch
const LINE = 240; // 12 pt
const font = "Courier New";

export interface ScreenplayDocxOptions {
  paper: Paper;
  titlePage: boolean;
  sceneNumbers: boolean;
  labels: { writtenBy: string; omitted?: string };
  production?: Production;
}

export async function screenplayDocx(src: ExportSource, o: ScreenplayDocxOptions): Promise<Blob> {
  const size = o.paper === "a4" ? { width: 11906, height: 16838 } : { width: 12240, height: 15840 };
  const margin = { top: TW, bottom: TW, left: 1.5 * TW, right: TW, header: 0.5 * TW, footer: 0.5 * TW };
  const text = size.width - margin.left - margin.right;
  // Left indent from the left margin, and the width of each element (as in the PDF).
  const col = {
    heading: { left: 0, width: text },
    action: { left: 0, width: text },
    character: { left: 2.2 * TW, width: 3.8 * TW },
    dialogue: { left: 1 * TW, width: 3.5 * TW },
    parenthetical: { left: 1.6 * TW, width: 2.5 * TW },
    transition: { left: 0, width: text },
  };
  const spacing = (before: number) => ({ line: LINE, lineRule: LineRuleType.EXACT, before: before * LINE, after: 0 });
  const runs = (p: SourceParagraph, upper = false) =>
    (p.runs.length ? p.runs : [{ text: "" }]).map((r) => new TextRun({ text: upper ? r.text.toUpperCase() : r.text, italics: r.italic, bold: r.bold, font, size: 24 }));

  const element = (p: SourceParagraph, kind: keyof typeof col, before: number, inCell = false, sceneNo?: string): Paragraph => {
    const c = col[kind];
    const width = inCell ? text / 2 : text;
    const indent = inCell
      ? { left: kind === "character" ? 0.9 * TW : kind === "parenthetical" ? 0.3 * TW : 0, right: 0 }
      : { left: c.left, right: Math.max(0, width - c.left - c.width) };
    const upper = kind === "heading" || kind === "character" || kind === "transition";
    let children = runs(p, upper);
    if (kind === "parenthetical") children = [new TextRun({ text: `(${plain(p).replace(/^\(|\)$/g, "")})`, font, size: 24 })];
    if (kind === "heading") children = [new TextRun({ text: `${sceneNo ? `${sceneNo}  ` : ""}${plain(p).toUpperCase()}`, bold: true, font, size: 24 })];
    return new Paragraph({
      children,
      indent,
      spacing: spacing(before),
      alignment: kind === "transition" ? AlignmentType.RIGHT : AlignmentType.LEFT,
      // Headings, cues and parentheticals never end a page alone.
      keepNext: kind === "heading" || kind === "character" || kind === "parenthetical",
      widowControl: true,
    });
  };

  const body: (Paragraph | Table)[] = [];
  const scenes = allScenes(src);
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  for (const entry of sceneNumbers(scenes.map((s) => s.id), o.production?.lock)) {
    if ("omitted" in entry) {
      body.push(element({ runs: [{ text: o.labels.omitted ?? "OMITTED" }] }, "heading", body.length ? 2 : 0, false, o.sceneNumbers ? entry.label : undefined));
      continue;
    }
    const scene = scenes.find((s) => s.id === entry.id)!;
    const paras = scene.paragraphs.filter((p) => plain(p) || p.el === "heading");
    if (paras[0]?.el !== "heading") paras.unshift({ el: "heading", runs: [{ text: scene.title }] });
    for (let i = 0; i < paras.length; i++) {
      const p = paras[i];
      const kind = !p.el || p.el === "panel" ? "action" : p.el;
      // Dual dialogue: this speech and the next «dual» one, side by side.
      if (kind === "character") {
        const end = (from: number) => {
          let k = from + 1;
          while (k < paras.length && (paras[k].el === "dialogue" || paras[k].el === "parenthetical")) k++;
          return k;
        };
        const a = end(i);
        if (paras[a]?.el === "character" && paras[a].dual) {
          const b = end(a);
          const cell = (list: SourceParagraph[]) =>
            new TableCell({
              borders: noBorders,
              width: { size: text / 2, type: WidthType.DXA },
              children: list.map((q) => element(q, (q.el ?? "dialogue") as keyof typeof col, 0, true)),
            });
          body.push(new Paragraph({ children: [], spacing: spacing(0) }));
          body.push(
            new Table({
              width: { size: text, type: WidthType.DXA },
              columnWidths: [text / 2, text / 2],
              borders: noBorders,
              rows: [new TableRow({ cantSplit: true, children: [cell(paras.slice(i, a)), cell(paras.slice(a, b))] })],
            }),
          );
          i = b - 1;
          continue;
        }
      }
      const before = kind === "heading" ? (body.length ? 2 : 0) : kind === "dialogue" || kind === "parenthetical" ? 0 : 1;
      body.push(element(p, kind, before, false, kind === "heading" && o.sceneNumbers ? entry.label : undefined));
    }
  }

  const pageNumber = new Header({
    children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [PageNumber.CURRENT, "."], font, size: 24 })] })],
  });
  const sections: ISectionOptions[] = [];
  if (o.titlePage) {
    const centred = (s: string, before: number, bold = false) =>
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: spacing(before), children: [new TextRun({ text: s, bold, font, size: 24 })] });
    sections.push({
      properties: { page: { size, margin } },
      children: [
        centred(src.title.toUpperCase(), 22, true),
        ...(src.author ? [centred(o.labels.writtenBy, 3), centred(src.author, 1)] : []),
      ],
    });
  }
  sections.push({
    // The first page of the script has no number; the others have it top right.
    properties: { page: { size, margin, pageNumbers: { start: 1 } }, titlePage: true },
    headers: { default: pageNumber, first: new Header({ children: [] }) },
    children: body,
  });
  const doc = new Document({
    creator: src.author || "Nonpaper",
    title: src.title,
    styles: { default: { document: { run: { font, size: 24 }, paragraph: { spacing: spacing(0) } } } },
    sections,
  });
  return Packer.toBlob(doc);
}
