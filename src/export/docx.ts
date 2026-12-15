import { BULLET_GLYPH, BULLET_MARKERS, ORDERED_MARKERS, isOrdered } from "../editor/lists";
import {
  FootnoteReferenceRun,
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  WidthType,
  Footer,
  Header,
  ImageRun,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  SectionType,
  TableOfContents,
  TextRun,
  Tab,
  TabStopType,
  VerticalAlignSection,
  type ISectionOptions,
} from "docx";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { fontNames, keepsTextStyles, monospace, type PrintLayout } from "./layout";
import { bundledFont, compile, contentsAt, contentsWord, deepest, lookOf, openings, styleLook, typeOf } from "./compile";
import { TAB_CM, bibliography, bibliographyAt, plain, titledMatter, type Chapter, type Look, type ExportSource, type Paragraph as Para, type Run } from "./source";
import { isBuiltIn } from "../editor/styles";
import { fit, pictureData } from "./images";
import { cartelle, countChars, roundedWords } from "./standards";
import type { ManuscriptLabels } from "./manuscriptPdf";

/**
 * The novel as a Word document with the writer's layout. Lines have an exact height, so Word
 * keeps the same grid as the PDF; chapters that start on a right-hand page are odd-page sections.
 */

const TW = 20; // twips per point
const MMTW = 1440 / 25.4; // twips per millimetre

const wordFont = (name: string) => {
  const id = bundledFont(name);
  return id ? (monospace(id) ? "Courier New" : fontNames[id]) : name;
};
const paraId = (id: string) => `np-${id.replace(/[^\w-]/g, "")}`;
const charId = (id: string) => `nc-${id.replace(/[^\w-]/g, "")}`;
const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.BOTH } as const;

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

/** `cover`: the front cover as a JPEG (Book › Cover), on a page of its own before the title page. */
export async function manuscriptDocx(source: ExportSource, l: PrintLayout, labels: ManuscriptLabels, cover?: Uint8Array): Promise<Blob> {
  const src = compile(source, keepsTextStyles(l), l.sceneTitles);
  const { styles } = src;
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

  const cm = (n: number) => Math.round((n / 2.54) * 1440);
  // Notes are Word's own footnotes, numbered by Word.
  const footnotes: Record<string, { children: Paragraph[] }> = {};
  /** Type as Word writes it; a font of the app by the name Word knows. */
  const typeProps = (x: Partial<Run>) => ({
    font: x.font ? wordFont(x.font) : undefined,
    size: x.size ? Math.round(x.size * 2) : undefined,
    color: x.color?.slice(1),
    allCaps: x.caps === "upper" || undefined,
    smallCaps: x.caps === "small" || undefined,
  });
  /** `extra`: the paragraph's own type, where it has no named style to carry it. */
  const runs = (rs: Run[], extra: Partial<Run> = {}) =>
    rs.map((x) => {
      if (x.note === undefined) {
        const run = new TextRun({
          ...(x.text.includes("\t") ? { children: x.text.split(/(\t)/).filter(Boolean).map((s) => (s === "\t" ? new Tab() : s)) } : { text: x.text }),
          style: x.cstyle ? charId(x.cstyle) : undefined,
          ...typeProps({ ...extra, ...x }),
          italics: x.italic || extra.italic,
          bold: x.bold || extra.bold,
          underline: x.underline || extra.underline || x.href ? {} : undefined,
          strike: x.strike,
          superScript: x.sup,
          subScript: x.sub,
          highlight: x.highlight ? "yellow" : undefined,
        });
        return x.href ? new ExternalHyperlink({ link: x.href, children: [run] }) : run;
      }
      const id = Object.keys(footnotes).length + 1;
      footnotes[id] = { children: [new Paragraph({ children: [new TextRun({ text: x.note, size: Math.round(size * 1.7) })] })] };
      return new FootnoteReferenceRun(id);
    });
  /** Tab stops and the page break of a paragraph; its indents are in `shape`. */
  const placement = (look: Look) => ({
    ...(look.tabs && { tabStops: look.tabs.map((s) => ({ type: { left: TabStopType.LEFT, center: TabStopType.CENTER, right: TabStopType.RIGHT }[s.kind], position: cm(s.at) })) }),
    ...(look.newPage && { pageBreakBefore: true }),
  });
  /** Spacing, indent and alignment of a look, over what the layout says. */
  const shape = (look: Look) => {
    const sz = look.size ?? size;
    const tall = sz * 1.15 > l.leading;
    return {
      spacing: {
        ...(look.leading ? { line: Math.round(look.leading * sz * TW), lineRule: LineRuleType.EXACT } : tall ? { line: Math.round(sz * 1.25 * TW), lineRule: LineRuleType.EXACT } : { line: line.line, lineRule: line.lineRule }),
        before: Math.round((look.spaceBefore ?? 0) * TW),
        after: Math.round((look.spaceAfter ?? 0) * TW),
      },
      indent:
        (look.left ?? look.right ?? look.firstLine) !== undefined
          ? { left: cm(look.left ?? 0), right: cm(look.right ?? 0), ...((look.firstLine ?? 0) < 0 ? { hanging: cm(-look.firstLine!) } : { firstLine: look.firstLine !== undefined ? cm(look.firstLine) : Math.round((look.indent ?? 0) * sz * TW) }) }
          : look.inset || look.indent !== undefined
            ? { ...(look.inset && { left: Math.round(look.inset * sz * TW), right: Math.round(look.inset * sz * TW) }), ...(look.indent !== undefined && { firstLine: Math.round(look.indent * sz * TW) }) }
            : undefined,
      ...(look.align && { alignment: ALIGN[look.align] }),
    };
  };
  const custom = styles.filter((s) => !isBuiltIn(s.id));
  /** Paragraphs in a line of taller words: an exact height would cut them. */
  const tallSpacing = (p: Para, sp: { line?: number; lineRule?: (typeof LineRuleType)[keyof typeof LineRuleType] }) => {
    const most = Math.max(0, ...p.runs.map((r) => r.size ?? styles.find((s) => s.id === r.cstyle)?.size ?? 0));
    return most * 1.15 > (sp.lineRule === LineRuleType.EXACT ? (sp.line ?? 0) / TW : Infinity) ? { ...sp, lineRule: LineRuleType.AT_LEAST } : sp;
  };
  const empty = () => new Paragraph({ spacing: line, children: [] });

  /* ---- Blocks inside a scene: headings, quotations, lists, pictures, tables ---- */
  const alignOf = (p: Para, fallback: (typeof AlignmentType)[keyof typeof AlignmentType]) =>
    p.align === "center" ? AlignmentType.CENTER : p.align === "right" ? AlignmentType.RIGHT : p.align === "justify" ? AlignmentType.BOTH : fallback;
  /** Headings inside the text come below the deepest chapter title, so the contents list only chapters. */
  const deep = deepest(src.chapters);
  let listInstance = 0;
  let lastList: string | undefined;
  /** One Word element for a block that is not plain body text, or undefined for body text. */
  const special = (p: Para): (Paragraph | Table)[] | undefined => {
    const isList = p.style === "bullet" || p.style === "ordered";
    if (!isList) lastList = undefined;
    if (p.style === "break") return [centred(l.sceneBreak || "* * *")];
    if (p.picture) {
      const pic = pictureData(p.picture.src);
      if (!pic || pic.type === "other" || !pic.width) return [new Paragraph({ spacing: line, alignment: AlignmentType.CENTER, children: [new TextRun({ text: `[${p.picture.alt}]`, italics: true })] })];
      // Sizes in pixels at 96 dpi, as docx measures them; never wider than the text, never taller than half a page.
      const box = fit(pic, (textW / TW) * (96 / 72), (L * l.leading * 0.5) * (96 / 72), 150 / 96);
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: Math.round(l.leading * TW * 0.5), after: Math.round(l.leading * TW * 0.5) },
          keepNext: false,
          children: [new ImageRun({ type: pic.type, data: pic.bytes, transformation: { width: Math.round(box.width), height: Math.round(box.height) }, altText: { name: p.picture.alt || "picture", description: p.picture.alt, title: p.picture.alt } })],
        }),
      ];
    }
    if (p.table) {
      const cols = Math.max(...p.table.rows.map((r) => r.length));
      const border = { style: BorderStyle.SINGLE, size: 4, color: "999999" };
      return [
        new Table({
          // Fixed widths in twips: some readers (Pages, Quick Look, LibreOffice) ignore percentages.
          width: { size: textW, type: WidthType.DXA },
          columnWidths: Array.from({ length: cols }, () => Math.floor(textW / cols)),
          layout: TableLayoutType.FIXED,
          borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
          rows: p.table.rows.map(
            (r, ri) =>
              new TableRow({
                tableHeader: p.table!.header && ri === 0,
                children: Array.from({ length: cols }, (_, ci) =>
                  new TableCell({
                    width: { size: Math.floor(textW / cols), type: WidthType.DXA },
                    children: [new Paragraph({ spacing: { line: Math.round(l.leading * TW), lineRule: LineRuleType.AUTO }, children: runs(r[ci] ?? [], { bold: (p.table!.header && ri === 0) || undefined }) })],
                  }),
                ),
              }),
          ),
        }),
        empty(),
      ];
    }
    const look = lookOf(styles, p);
    const styled = Object.keys(look).some((k) => k !== "align");
    if (p.style === "h2" || p.style === "h3") {
      const level = Math.min(6, deep + (p.style === "h2" ? 1 : 2));
      return [
        new Paragraph({
          heading: HEADINGS[level - 1],
          ...(styled ? shape(look) : { spacing: { ...line, before: Math.round(l.leading * TW) } }),
          keepNext: true,
          ...placement(look),
          alignment: look.align ? ALIGN[look.align] : AlignmentType.LEFT,
          children: runs(p.runs, { bold: true, ...(p.style === "h3" && { italic: true }), ...typeOf(look) }),
        }),
      ];
    }
    if (p.style === "quote") {
      const own = shape({ inset: 720 / TW / (look.size ?? size), ...look });
      return [new Paragraph({ ...own, ...placement(look), spacing: tallSpacing(p, own.spacing), alignment: look.align ? ALIGN[look.align] : AlignmentType.LEFT, children: runs(p.runs, typeOf(look)) })];
    }
    if (isList) {
      const ref = p.marker ? `marker-${p.marker}` : p.style === "ordered" ? "numbers" : "bullets";
      if (lastList !== ref && !p.cont) listInstance++;
      lastList = ref;
      return [
        new Paragraph({
          ...placement(look),
          spacing: tallSpacing(p, styled ? shape(look).spacing : line),
          alignment: alignOf(p, AlignmentType.LEFT),
          ...(p.cont
            ? { indent: { left: 720 * ((p.depth ?? 0) + 1) } }
            : { numbering: { reference: ref, level: Math.min(p.depth ?? 0, 2), instance: listInstance } }),
          children: runs(p.runs, typeOf(look)),
        }),
      ];
    }
    return undefined;
  };
  /** `level`: a chapter's heading, 1 at the top; Word builds its contents and navigation from them. */
  const centred = (s: string, opts: { bold?: boolean; scale?: number; align?: "center" | "left"; level?: number } = {}) =>
    new Paragraph({
      heading: opts.level ? HEADINGS[Math.min(6, opts.level) - 1] : undefined,
      alignment: opts.align === "left" ? AlignmentType.LEFT : AlignmentType.CENTER,
      spacing: opts.scale && opts.scale > 1.15 ? { ...line, line: Math.round(Math.max(l.leading, size * opts.scale * 1.2) * TW) } : line,
      keepNext: true,
      children: [new TextRun({ text: s, bold: opts.bold ?? (opts.level ? false : undefined), size: opts.scale ? Math.round(size * opts.scale * 2) : undefined })],
    });

  /** A paragraph of body text, or in one of the writer's styles. */
  const bodyPara = (p: Para, flush: boolean) => {
    const styled = p.styleId && custom.some((s) => s.id === p.styleId);
    const look = lookOf(styles, p);
    if (styled) {
      // The named style carries it all: only what was set by hand is written on the paragraph.
      const own = p.direct ? shape(look) : undefined;
      const base = own?.spacing ?? shape(styleLook(styles, p.styleId!)).spacing;
      const spacing = tallSpacing(p, base);
      return new Paragraph({
        style: paraId(p.styleId!),
        ...placement(look),
        ...(p.direct && (p.direct.left ?? p.direct.right ?? p.direct.firstLine) !== undefined && { indent: own?.indent }),
        spacing: own || spacing !== base ? spacing : undefined,
        alignment: p.align ? ALIGN[p.align] : undefined,
        widowControl: l.widows,
        children: runs(p.runs),
      });
    }
    const own = shape(look);
    const changed = look.leading || look.spaceBefore !== undefined || look.spaceAfter !== undefined || (look.size ?? 0) * 1.15 > l.leading;
    const spacing = changed ? own.spacing : l.indent === 0 ? { ...line, after: Math.round(l.leading * TW) } : line;
    return new Paragraph({
      ...placement(look),
      spacing: tallSpacing(p, spacing),
      indent: own.indent ?? (flush ? undefined : { firstLine: Math.round(l.indent * size * TW) }),
      alignment: look.align ? ALIGN[look.align] : l.align === "justify" ? AlignmentType.BOTH : AlignmentType.LEFT,
      widowControl: l.widows,
      children: runs(p.runs, typeOf(look)),
    });
  };

  /* ---- Body: one section per chapter that opens a page ---- */
  type Block = Paragraph | Table | TableOfContents;
  /** `bare`: pages with no running head and no number (copyright, dedication, contents). */
  interface Part {
    children: Block[];
    bare?: boolean;
    foot?: boolean;
  }
  const parts: Part[] = [];
  let body: Block[] = [];
  const endPart = (kind: Omit<Part, "children"> = {}) => {
    if (body.length) parts.push({ children: body, ...kind });
    body = [];
  };
  const bold = !mono && l.chapter.scale <= 1.15;
  const heading = (s: string) => (l.chapter.uppercase ? s.toUpperCase() : s);
  const drop = (of: number) => {
    for (let k = 0; k < Math.round(L * of); k++) body.push(empty());
  };
  // The bibliography closes the book, before the acknowledgements, hanging indent as in every style guide.
  const bib = bibliography(src, src.cited ?? []);
  const bibAt = bib.length ? bibliographyAt(src.chapters) : -1;
  const writeBibliography = () => {
    endPart();
    body.push(
      centred(src.noteLabels?.bibliography ?? "Bibliography", { bold: true, scale: l.chapter.scale, align: l.chapter.align, level: 1 }),
      empty(),
      ...bib.map((b) => new Paragraph({ spacing: { ...line, after: Math.round(l.leading * TW * 0.5) }, indent: { left: 720, hanging: 720 }, children: [new TextRun(b)] })),
    );
    endPart();
  };
  const writeContents = () => {
    endPart();
    const word = labels.contents || contentsWord(src.language);
    drop(l.chapter.drop * 0.5);
    // Not a heading: the contents do not list themselves. Word fills in the page numbers when it opens the file.
    body.push(centred(heading(word), { bold, scale: l.chapter.scale, align: l.chapter.align }), empty());
    body.push(new TableOfContents(word, { hyperlink: true, headingStyleRange: `1-${deep}` }));
    endPart({ bare: true });
  };
  /** A dedication, an epigraph or a copyright page: no title, its own place on the page. */
  const matterPage = (ch: Chapter) => {
    endPart();
    const foot = ch.matter === "copyright";
    if (!foot) drop(0.3);
    for (const p of ch.scenes.flatMap((s) => s.paragraphs)) {
      if (p.picture || p.table || p.style) {
        body.push(...(special(p) ?? []));
        continue;
      }
      const look = lookOf(styles, p);
      if (!plain(p)) continue;
      const spacing = shape(look).spacing;
      body.push(new Paragraph({ spacing: tallSpacing(p, spacing), alignment: look.align ? ALIGN[look.align] : foot ? AlignmentType.LEFT : AlignmentType.CENTER, children: runs(p.runs, typeOf(look)) }));
    }
    if (!body.length) body.push(empty());
    endPart({ bare: true, foot });
  };
  const tocAt = l.toc && src.chapters.some((c) => c.title) ? contentsAt(src.chapters) : -1;
  openings(src.chapters, l).forEach(({ chapter: ch, page: opens, part, own }, ci) => {
    if (ci === bibAt) writeBibliography();
    if (ci === tocAt) writeContents();
    if (ch.matter && !titledMatter(ch.matter)) return matterPage(ch);
    if (opens || ci === bibAt) {
      endPart();
      if (ch.title) {
        drop(part && own && l.partPage ? Math.max(0.38, l.chapter.drop) : l.chapter.drop);
        body.push(centred(heading(ch.title), { bold, scale: l.chapter.scale, align: l.chapter.align, level: ch.depth + 1 }));
        body.push(empty());
      }
    } else if (ch.title) {
      if (ch.separator) body.push(empty(), centred(ch.separator));
      body.push(empty(), centred(heading(ch.title), { scale: l.chapter.scale, align: l.chapter.align, level: ch.depth + 1 }), empty());
    } else if (ch.separator ?? l.sceneBreak) body.push(centred(ch.separator ?? l.sceneBreak));
    else if (ch.separator === "") body.push(empty());
    ch.scenes.forEach((scene, si) => {
      let first = true;
      const turn = si > 0 && !!scene.page;
      const mark = scene.separator ?? l.sceneBreak;
      if (turn) body.push(new Paragraph({ pageBreakBefore: true, spacing: line }));
      if (scene.titled) {
        if (si > 0 && !turn) body.push(empty(), scene.separator ? centred(scene.separator) : empty(), ...(scene.separator ? [empty()] : []));
        body.push(centred(scene.title, { bold: true, align: l.chapter.align }), empty());
        first = true;
      } else if (si > 0 && !turn) {
        body.push(empty());
        if (mark) body.push(centred(mark), empty());
      }
      scene.paragraphs.forEach((p) => {
        const block = special(p);
        if (block) {
          body.push(...block);
          first = p.style === "break";
          return;
        }
        if (!plain(p) && !p.runs.some((r) => r.note !== undefined)) return;
        body.push(bodyPara(p, l.indent === 0 || (l.flushFirst && first)));
        first = false;
      });
    });
  });
  if (l.end) body.push(empty(), centred(l.end));
  endPart();
  if (bibAt === src.chapters.length) writeBibliography();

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
  let numbered = false;
  parts.forEach(({ children, bare, foot }, i) => {
    // Manuscripts number from the first page of text; books count every page.
    const restart = !bare && !numbered && !l.mirror;
    if (!bare) numbered = true;
    // The copyright page goes on the back of the title page.
    const recto = l.chapter.start === "recto" && l.mirror && !(foot && i === 0 && l.titlePage);
    const none = () => ({ default: new Header({ children: [] }), even: new Header({ children: [] }), first: new Header({ children: [] }) });
    const noFoot = () => ({ default: new Footer({ children: [] }), even: new Footer({ children: [] }), first: new Footer({ children: [] }) });
    sections.push({
      properties: {
        page: restart ? { ...page, pageNumbers: { start: 1 } } : page,
        type: recto ? SectionType.ODD_PAGE : SectionType.NEXT_PAGE,
        verticalAlign: foot ? VerticalAlignSection.BOTTOM : undefined,
        // The chapter's first page has no running head.
        titlePage: l.runningHead !== "none",
      },
      headers: bare ? none() : { default: headFor(true), even: headFor(false), first: new Header({ children: [] }) },
      footers: bare ? noFoot() : { default: footFor(true), even: footFor(false), first: openingFoot },
      children,
    });
  });

  const doc = new Document({
    creator: src.author || "Nonpaper",
    title: src.title,
    defaultTabStop: cm(TAB_CM),
    evenAndOddHeaderAndFooters: l.mirror,
    footnotes,
    hyphenation: l.hyphenate ? { autoHyphenation: true } : undefined,
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: ["•", "–", "◦"].map((text, level) => ({ level, format: LevelFormat.BULLET, text, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } } })),
        },
        // One numbering per marker the writer can choose (src/editor/lists.ts), the same at every depth.
        ...[...BULLET_MARKERS, ...ORDERED_MARKERS].map((m) => ({
          reference: `marker-${m}`,
          levels: [0, 1, 2].map((level) => ({
            level,
            ...(isOrdered(m)
              ? { format: ({ "1": LevelFormat.DECIMAL, a: LevelFormat.LOWER_LETTER, A: LevelFormat.UPPER_LETTER, i: LevelFormat.LOWER_ROMAN, I: LevelFormat.UPPER_ROMAN } as const)[m[0] as "1"], text: `%${level + 1}${m[1]}` }
              : { format: LevelFormat.BULLET, text: BULLET_GLYPH[m] }),
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        })),
        {
          reference: "numbers",
          levels: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN].map((format, level) => ({ level, format, text: `%${level + 1}.`, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } } })),
        },
      ],
    },
    styles: {
      // Headings in the book's own type, not Word's blue: chapters first, then the headings inside the text.
      paragraphStyles: [
        ...[1, 2, 3, 4, 5, 6].map((n) => ({
          id: `Heading${n}`,
          name: `heading ${n}`,
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font, bold: n > deep, italics: n === deep + 2, size: size * 2, color: "000000" },
          paragraph: { keepNext: true, outlineLevel: n - 1 },
        })),
        // Entries of the contents: deeper ones further in, page numbers on the right edge.
        ...Array.from({ length: deep }, (_, k) => ({
          id: `TOC${k + 1}`,
          name: `toc ${k + 1}`,
          basedOn: "Normal",
          next: "Normal",
          paragraph: { spacing: line, indent: { left: Math.round(k * size * 1.5 * TW) }, rightTabStop: textW },
        })),
        // The writer's own styles, by name: changing one in Word changes every paragraph that uses it.
        ...custom
          .filter((s) => s.kind === "paragraph")
          .map((s) => {
            const look = styleLook(styles, s.id);
            return {
              id: paraId(s.id),
              name: s.name || s.id,
              basedOn: "Normal",
              quickFormat: true,
              run: { ...typeProps(typeOf(look)), bold: look.bold, italics: look.italic, underline: look.underline ? {} : undefined },
              paragraph: { alignment: l.align === "justify" ? AlignmentType.BOTH : AlignmentType.LEFT, ...shape(look), ...(look.indent === undefined && !look.inset && l.indent > 0 && { indent: { firstLine: Math.round(l.indent * size * TW) } }) },
            };
          }),
      ],
      characterStyles: custom
        .filter((s) => s.kind === "character")
        .map((s) => ({ id: charId(s.id), name: s.name || s.id, quickFormat: true, run: { ...typeProps(typeOf(s)), bold: s.bold, italics: s.italic, underline: s.underline ? {} : undefined } })),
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
