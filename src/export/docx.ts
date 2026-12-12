import {
  FootnoteReferenceRun,
  AlignmentType,
  Document,
  Footer,
  Header,
  ImageRun,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  SectionType,
  TextRun,
  type ISectionOptions,
} from "docx";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { fontNames, monospace, type PrintLayout } from "./layout";
import { bibliography, plain, type ExportSource, type Run } from "./source";
import { cartelle, countChars, roundedWords } from "./standards";
import type { ManuscriptLabels } from "./manuscriptPdf";

/**
 * The novel as a Word document with the writer's layout. Lines have an exact height, so Word
 * keeps the same grid as the PDF; chapters that start on a right-hand page are odd-page sections.
 */

const TW = 20; // twips per point
const MMTW = 1440 / 25.4; // twips per millimetre

/** `cover`: the front cover as a JPEG (Book › Cover), on a page of its own before the title page. */
export async function manuscriptDocx(src: ExportSource, l: PrintLayout, labels: ManuscriptLabels, cover?: Uint8Array): Promise<Blob> {
  const W = Math.round(l.page.width * MMTW);
  const H = Math.round(l.page.height * MMTW);
  const mono = monospace(l.font);
  const grid = mono ? l.grid : null;
  // Courier Prime matches Courier New metrics: Word on any computer keeps the grid with either.
  const font = mono ? "Courier New" : fontNames[l.font];
  const size = l.size;
  const line = { line: Math.round(l.leading * TW), lineRule: LineRuleType.EXACT, before: 0, after: 0 };

  const charW = 0.6 * size; // Courier: 10 characters an inch at 12 pt
  const textW = grid ? Math.round(grid.chars * charW * TW) : W - Math.round((l.margins.inner + l.margins.outer) * MMTW);
  const L = grid ? grid.lines : Math.floor((H / TW - (l.margins.top + l.margins.bottom) * (72 / 25.4)) / l.leading);
  const inner = grid ? Math.floor((W - textW) / 2) : Math.round(l.margins.inner * MMTW);
  const outer = grid ? inner : Math.round(l.margins.outer * MMTW);
  const vTop = grid ? Math.floor((H - L * l.leading * TW) / 2) : Math.round(l.margins.top * MMTW);
  const vBottom = grid ? vTop : Math.round(l.margins.bottom * MMTW);
  const margin = { top: vTop, bottom: vBottom, left: inner, right: outer, header: Math.round(vTop / 2), footer: Math.round(vBottom / 2) };

  // Notes are Word's own footnotes, numbered by Word.
  const footnotes: Record<string, { children: Paragraph[] }> = {};
  const runs = (rs: Run[]) =>
    rs.map((x) => {
      if (x.note === undefined) return new TextRun({ text: x.text, italics: x.italic, bold: x.bold });
      const id = Object.keys(footnotes).length + 1;
      footnotes[id] = { children: [new Paragraph({ children: [new TextRun({ text: x.note, size: Math.round(size * 1.7) })] })] };
      return new FootnoteReferenceRun(id);
    });
  const empty = () => new Paragraph({ spacing: line, children: [] });
  const centred = (s: string, opts: { bold?: boolean; scale?: number; align?: "center" | "left" } = {}) =>
    new Paragraph({
      alignment: opts.align === "left" ? AlignmentType.LEFT : AlignmentType.CENTER,
      spacing: opts.scale && opts.scale > 1.15 ? { ...line, line: Math.round(Math.max(l.leading, size * opts.scale * 1.2) * TW) } : line,
      keepNext: true,
      children: [new TextRun({ text: s, bold: opts.bold, size: opts.scale ? Math.round(size * opts.scale * 2) : undefined })],
    });

  /* ---- Body: one section per chapter that opens a page ---- */
  const chapters: Paragraph[][] = [];
  let body: Paragraph[] = [];
  src.chapters.forEach((ch, ci) => {
    const opens = ch.title && l.chapter.start !== "continue";
    if (opens || ci === 0) {
      if (body.length) chapters.push(body);
      body = [];
      if (ch.title) {
        for (let k = 0; k < Math.round(L * l.chapter.drop); k++) body.push(empty());
        body.push(centred(l.chapter.uppercase ? ch.title.toUpperCase() : ch.title, { bold: !mono && l.chapter.scale <= 1.15, scale: l.chapter.scale, align: l.chapter.align }));
        body.push(empty());
      }
    } else if (ch.title) {
      body.push(empty(), centred(l.chapter.uppercase ? ch.title.toUpperCase() : ch.title, { scale: l.chapter.scale, align: l.chapter.align }), empty());
    } else if (l.sceneBreak) body.push(centred(l.sceneBreak));
    ch.scenes.forEach((scene, si) => {
      let first = si === 0;
      if (si > 0) {
        body.push(empty());
        if (l.sceneBreak) body.push(centred(l.sceneBreak), empty());
      }
      scene.paragraphs.forEach((p) => {
        if (!plain(p) && !p.runs.some((r) => r.note !== undefined)) return;
        const flush = l.indent === 0 || (l.flushFirst && first);
        body.push(
          new Paragraph({
            spacing: l.indent === 0 ? { ...line, after: Math.round(l.leading * TW) } : line,
            indent: flush ? undefined : { firstLine: Math.round(l.indent * size * TW) },
            alignment: l.align === "justify" ? AlignmentType.BOTH : AlignmentType.LEFT,
            widowControl: l.widows,
            children: runs(p.runs),
          }),
        );
        first = false;
      });
    });
  });
  if (l.end) body.push(empty(), centred(l.end));
  if (body.length) chapters.push(body);
  // The bibliography closes the book, on a page of its own, hanging indent as in every style guide.
  const bib = bibliography(src, src.cited ?? []);
  if (bib.length)
    chapters.push([
      centred(src.noteLabels?.bibliography ?? "Bibliography", { bold: true, scale: l.chapter.scale, align: l.chapter.align }),
      empty(),
      ...bib.map((b) => new Paragraph({ spacing: { ...line, after: Math.round(l.leading * TW * 0.5) }, indent: { left: 720, hanging: 720 }, children: [new TextRun(b)] })),
    ]);

  /* ---- Running heads and page numbers ---- */
  const surname = src.author.trim().split(/\s+/).pop() ?? "";
  const para = (align: (typeof AlignmentType)[keyof typeof AlignmentType], parts: (string | "#")[]) =>
    new Paragraph({
      alignment: align,
      children: parts.map((x) => (x === "#" ? new TextRun({ children: [PageNumber.CURRENT], size: Math.round(size * 1.7) }) : new TextRun({ text: x, size: Math.round(size * 1.7) }))),
    });
  const outside = (recto: boolean) => (recto || !l.mirror ? AlignmentType.RIGHT : AlignmentType.LEFT);
  const headFor = (recto: boolean) => {
    const parts: Paragraph[] = [];
    if (l.runningHead === "manuscript") parts.push(para(AlignmentType.RIGHT, [`${surname ? `${surname} / ` : ""}${src.title.toUpperCase()} / `, "#"]));
    if (l.runningHead === "book") parts.push(para(AlignmentType.CENTER, [recto ? src.title : src.author || src.title]));
    if (l.pageNumbers === "top-right") parts.push(para(AlignmentType.RIGHT, ["#"]));
    if (l.pageNumbers === "top-outside") parts.push(para(outside(recto), ["#"]));
    return new Header({ children: parts });
  };
  const footFor = (recto: boolean) => {
    const parts: Paragraph[] = [];
    if (l.pageNumbers === "bottom-center") parts.push(para(AlignmentType.CENTER, ["#"]));
    if (l.pageNumbers === "bottom-outside") parts.push(para(outside(recto), ["#"]));
    return new Footer({ children: parts });
  };
  const openingFoot = l.pageNumbers.startsWith("bottom") ? footFor(true) : new Footer({ children: [] });

  /* ---- Title page ---- */
  const title: Paragraph[] = [];
  const pad = (n: number) => {
    for (let k = 0; k < n; k++) title.push(empty());
  };
  if (l.runningHead === "manuscript") {
    title.push(
      new Paragraph({
        spacing: line,
        tabStops: [{ type: "right", position: W - inner - outer }],
        children: [new TextRun(src.author), new TextRun({ text: `\t${labels.aboutWords(roundedWords(src.words))}` })],
      }),
    );
    pad(Math.round(L / 2) - 2);
    title.push(centred(src.title.toUpperCase()), empty());
    if (src.author) title.push(centred(`${labels.by} ${src.author}`));
  } else {
    pad(Math.round(L * 0.3));
    if (!mono && src.author) title.push(centred(src.author.toUpperCase()), empty());
    title.push(centred(mono ? src.title.toUpperCase() : src.title, { bold: mono, scale: mono ? 1 : 2.2 }));
    if (mono && src.author) title.push(empty(), centred(src.author));
    if (grid) {
      const chars = countChars(src.chapters.flatMap((c) => c.scenes.flatMap((s) => s.paragraphs.map(plain))));
      pad(Math.max(1, L - Math.round(L * 0.3) - 6));
      title.push(centred(labels.charsAndCartelle(chars, Math.ceil(cartelle(chars)))));
    }
  }

  const page = { size: { width: W, height: H }, margin };
  const sections: ISectionOptions[] = [];
  if (cover) {
    // The whole page, kept at the cover's 5:8 proportions; Word measures pictures in pixels (96 dpi).
    const edge = Math.round(10 * MMTW);
    const fitW = Math.min(W - 2 * edge, ((H - 2 * edge) * 1600) / 2560);
    const px = (tw: number) => Math.round((tw / 1440) * 96);
    sections.push({
      properties: { page: { size: { width: W, height: H }, margin: { top: edge, bottom: 0, left: edge, right: edge, header: 0, footer: 0 } } },
      headers: { default: new Header({ children: [] }) },
      footers: { default: new Footer({ children: [] }) },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { line: 240, lineRule: LineRuleType.AUTO, before: 0, after: 0 },
          children: [new ImageRun({ type: "jpg", data: cover, transformation: { width: px(fitW), height: px((fitW * 2560) / 1600) }, altText: { name: "cover", description: src.title, title: src.title } })],
        }),
      ],
    });
  }
  if (l.titlePage)
    sections.push({ properties: { page, titlePage: true }, headers: { first: new Header({ children: [] }) }, footers: { first: new Footer({ children: [] }) }, children: title });
  chapters.forEach((children, i) => {
    sections.push({
      properties: {
        page: i === 0 && !l.mirror ? { ...page, pageNumbers: { start: 1 } } : page,
        type: l.chapter.start === "recto" && l.mirror ? SectionType.ODD_PAGE : SectionType.NEXT_PAGE,
        // The chapter's first page has no running head.
        titlePage: l.runningHead !== "none",
      },
      headers: { default: headFor(true), even: headFor(false), first: new Header({ children: [] }) },
      footers: { default: footFor(true), even: footFor(false), first: openingFoot },
      children,
    });
  });

  const doc = new Document({
    creator: src.author || "Nonpaper",
    title: src.title,
    evenAndOddHeaderAndFooters: l.mirror,
    footnotes,
    hyphenation: l.hyphenate ? { autoHyphenation: true } : undefined,
    styles: {
      default: {
        document: {
          run: { font, size: size * 2, language: { value: src.language === "it" ? "it-IT" : src.language === "en" ? "en-US" : src.language } },
          paragraph: { spacing: line },
        },
      },
    },
    sections,
  });
  const blob = await Packer.toBlob(doc);
  if (!l.mirror) return blob;

  // docx has no option for mirrored margins: add Word's <w:mirrorMargins/> to the settings.
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const settings = strFromU8(files["word/settings.xml"]);
  // The schema fixes the order: mirrorMargins comes after displayBackgroundShape and before defaultTabStop.
  const withMirror = settings.includes("<w:displayBackgroundShape/>")
    ? settings.replace("<w:displayBackgroundShape/>", "<w:displayBackgroundShape/><w:mirrorMargins/>")
    : settings.replace("<w:defaultTabStop", "<w:mirrorMargins/><w:defaultTabStop");
  files["word/settings.xml"] = strToU8(withMirror);
  return new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], { type: blob.type });
}
