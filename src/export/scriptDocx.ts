import { AlignmentType, Document, Header, LineRuleType, Packer, PageNumber, Paragraph, Tab, TextRun, UnderlineType, type ISectionOptions } from "docx";
import { layoutScript, type Block, type ScriptLabels } from "./scriptLayout";
import type { Paper } from "./pdf";
import type { ExportSource, Run } from "./source";

/**
 * Plays, monologues, radio and comics as a Word document (see scriptLayout.ts). Cells side by side become one
 * paragraph with tab stops and a hanging indent, so the writer can go on editing it as plain text.
 */

const TW = 20; // twips a point

export async function scriptDocx(src: ExportSource, o: { paper: Paper; titlePage: boolean; labels: ScriptLabels }): Promise<Blob> {
  const l = layoutScript(src, o.paper, o.labels);
  const size = o.paper === "a4" ? { width: 11906, height: 16838 } : { width: 12240, height: 15840 };
  const margin = { top: l.margins.top * TW, bottom: l.margins.bottom * TW, left: l.margins.left * TW, right: l.margins.right * TW, header: l.margins.top * 10, footer: l.margins.bottom * 10 };
  const line = Math.round(l.leading * TW);
  const font = l.wordFont;
  const points = Math.round(l.size * 2);
  const run = (r: Run) =>
    new TextRun({ text: r.text, bold: r.bold, italics: r.italic, strike: r.strike, ...(r.underline && { underline: { type: UnderlineType.SINGLE } }), font, size: points });

  const paragraph = (b: Block, first = false): Paragraph => {
    const last = b.cells[b.cells.length - 1];
    const start = b.cells[0].x;
    return new Paragraph({
      children: b.cells.flatMap((c, i) => [...(i ? [new TextRun({ children: [new Tab()], font, size: points })] : []), ...c.runs.map(run)]),
      alignment: b.align === "center" ? AlignmentType.CENTER : b.align === "right" ? AlignmentType.RIGHT : AlignmentType.LEFT,
      indent: { left: Math.round(last.x * TW), hanging: Math.round((last.x - start) * TW), right: Math.max(0, Math.round((l.width - last.x - last.w) * TW)) },
      tabStops: b.cells.slice(1).map((c) => ({ type: "left" as const, position: Math.round(c.x * TW) })),
      spacing: { line, lineRule: LineRuleType.AT_LEAST, before: b.before * line, after: 0 },
      keepNext: b.keepNext,
      widowControl: true,
      pageBreakBefore: b.page && !first,
    });
  };

  const centred = (s: string, before: number, bold = false, scale = 1) =>
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: before * line, after: 0 }, children: [new TextRun({ text: s, bold, font, size: Math.round(points * scale) })] });
  const sections: ISectionOptions[] = [];
  if (o.titlePage) {
    sections.push({
      properties: { page: { size, margin } },
      children: [
        centred(l.title.toUpperCase(), 14, true, 1.5),
        ...(l.author ? [centred(o.labels.writtenBy, 2), centred(l.author, 0)] : []),
        ...(l.note ? [centred(l.note, 3)] : []),
        ...(l.cast
          ? [
              new Paragraph({ pageBreakBefore: true, children: [new TextRun({ text: l.cast.label.toUpperCase(), bold: true, font, size: points })], spacing: { after: line } }),
              ...l.cast.names.map((n) => new Paragraph({ children: [new TextRun({ text: n, font, size: points })], spacing: { after: line / 3 } })),
            ]
          : []),
      ],
    });
  }
  const number = new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [PageNumber.CURRENT], font, size: points })] })] });
  sections.push({
    properties: { page: { size, margin, pageNumbers: { start: 1 } }, titlePage: true },
    headers: { default: number, first: new Header({ children: [] }) },
    children: l.blocks.map((b, i) => paragraph(b, i === 0)),
  });
  return Packer.toBlob(
    new Document({ creator: src.author || "Nonpaper", title: src.title, styles: { default: { document: { run: { font, size: points } } } }, sections }),
  );
}
