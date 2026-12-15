import { BULLET_GLYPH, BULLET_MARKERS, ORDERED_MARKERS, isOrdered, type ListMarker } from "../editor/lists";
import { strToU8, zipSync, type Zippable } from "fflate";
import { fontNames, keepsTextStyles, monospace, type PrintLayout } from "./layout";
import { isBuiltIn } from "../editor/styles";
import { bundledFont, compile, contentsAt, contentsWord, deepest, openings, styleLook, typeOf, type ContentsEntry } from "./compile";
import { bibliography, bibliographyAt, plain, titledMatter, type Chapter, type ExportSource, type Look, type Paragraph, type Run } from "./source";
import { fit, pictureData } from "./images";
import { cartelle, countChars, roundedWords } from "./standards";
import type { ManuscriptLabels } from "./manuscriptPdf";

/**
 * The book as OpenDocument Text (ODF 1.3), for LibreOffice, Collabora, Google Docs and Word.
 * It follows the writer's print layout like the Word export: page size, margins, font, size,
 * leading, first-line indent. Real named styles (Text Body, Heading 1-3, Quotations, one list
 * style per marker) so the writer can restyle the whole book in the word processor;
 * notes are ODF's own footnotes.
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => String(Math.round(n * 1000) / 1000);
const pt = (n: number) => `${num(n)}pt`;
const mm = (n: number) => `${num(n)}mm`;
const PT_PER_MM = 72 / 25.4;

/** Text in a paragraph: ODF collapses spaces, so runs of them, tabs and line breaks are elements. */
const text = (s: string) =>
  esc(s)
    .replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`)
    .replace(/\t/g, "<text:tab/>")
    .replace(/\n/g, "<text:line-break/>");

const NS = [
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"',
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"',
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"',
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"',
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"',
  'xmlns:xlink="http://www.w3.org/1999/xlink"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"',
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"',
].join(" ");

// Every marker the writer can choose (src/editor/lists.ts) has a list style; unmarked lists change sign with depth.
const MARKERS: ListMarker[] = [...BULLET_MARKERS, ...ORDERED_MARKERS];
const listStyleName = (p: Paragraph) => (p.marker ? `List_${MARKERS.indexOf(p.marker) + 1}` : p.style === "ordered" ? "Numbering_20_123" : "List_20_Bullet");
const LEVELS = 10;

function listStyle(name: string, display: string, level: (n: number) => string): string {
  let out = `<text:list-style style:name="${name}" style:display-name="${esc(display)}">`;
  for (let n = 1; n <= LEVELS; n++) {
    const props = `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${mm(10 * n)}" fo:text-indent="-5mm" fo:margin-left="${mm(10 * n)}"/></style:list-level-properties>`;
    out += level(n).replace("PROPS", props);
  }
  return out + "</text:list-style>";
}
const bulletLevel = (glyph: (n: number) => string) => (n: number) =>
  `<text:list-level-style-bullet text:level="${n}" text:bullet-char="${glyph(n)}">PROPS</text:list-level-style-bullet>`;
const numberLevel = (format: (n: number) => string, suffix: string) => (n: number) =>
  `<text:list-level-style-number text:level="${n}" style:num-format="${format(n)}" style:num-suffix="${suffix}">PROPS</text:list-level-style-number>`;

function listStyles(): string {
  const out = [
    listStyle("List_20_Bullet", "List Bullet", bulletLevel((n) => ["•", "–", "◦"][(n - 1) % 3])),
    listStyle("Numbering_20_123", "Numbering 123", numberLevel((n) => ["1", "a", "i"][(n - 1) % 3], ".")),
  ];
  MARKERS.forEach((m, i) =>
    out.push(listStyle(`List_${i + 1}`, `List ${m}`, isOrdered(m) ? numberLevel(() => m[0], m[1]) : bulletLevel(() => BULLET_GLYPH[m]))),
  );
  return out.join("\n");
}

function languageAttrs(lang: string) {
  const [l, c] = lang.split(/[-_]/);
  const country = c ?? ({ it: "IT", en: "US", fr: "FR", de: "DE", es: "ES", pt: "PT" } as Record<string, string>)[l];
  return `fo:language="${esc(l || "zxx")}"${country ? ` fo:country="${esc(country.toUpperCase())}"` : ""}`;
}

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", bmp: "image/bmp" };

/** `cover`: the front cover as a JPEG, on a page of its own before the title page. */
export async function toOdt(source: ExportSource, l: PrintLayout, labels: ManuscriptLabels, cover?: Uint8Array): Promise<Uint8Array> {
  const src = compile(source, keepsTextStyles(l), l.sceneTitles);
  const { styles } = src;
  const custom = styles.filter((s) => !isBuiltIn(s.id));
  const deep = deepest(src.chapters);
  const mono = monospace(l.font);
  const grid = mono ? l.grid : null;
  // Courier Prime matches Courier New metrics, as in the Word export.
  const font = mono ? "Courier New" : fontNames[l.font];
  const size = l.size;
  const W = l.page.width * PT_PER_MM;
  const H = l.page.height * PT_PER_MM;

  // The text block, in points: from the grid with a monospace font (centred), from the margins otherwise.
  const textW = grid ? grid.chars * 0.6 * size : W - (l.margins.inner + l.margins.outer) * PT_PER_MM;
  const lines = grid ? grid.lines : Math.floor((H - (l.margins.top + l.margins.bottom) * PT_PER_MM) / l.leading);
  const textH = lines * l.leading;
  const inner = grid ? (W - textW) / 2 : l.margins.inner * PT_PER_MM;
  const outer = grid ? inner : l.margins.outer * PT_PER_MM;
  const top = grid ? (H - textH) / 2 : l.margins.top * PT_PER_MM;
  const bottom = grid ? top : l.margins.bottom * PT_PER_MM;

  /* ---- Automatic styles: a paragraph style's variant (alignment, page break), text marks, tables ---- */
  const autos = new Map<string, { name: string; xml: string }>();
  const auto = (family: "paragraph" | "text" | "table" | "table-column" | "table-cell" | "graphic", parent: string | null, props: string, extra = "") => {
    const key = `${family}|${parent}|${props}|${extra}`;
    const known = autos.get(key);
    if (known) return known.name;
    const prefix = { paragraph: "P", text: "T", table: "Tbl", "table-column": "Col", "table-cell": "Cell", graphic: "fr" }[family];
    const name = `${prefix}${[...autos.values()].filter((a) => a.name.startsWith(prefix) && /^\d+$/.test(a.name.slice(prefix.length))).length + 1}`;
    autos.set(key, { name, xml: `<style:style style:name="${name}" style:family="${family}"${parent ? ` style:parent-style-name="${parent}"` : ""}${extra}>${props}</style:style>` });
    return name;
  };
  const usedFonts = new Set<string>();
  const face = (name: string) => {
    const id = bundledFont(name);
    const n = id ? (monospace(id) ? "Courier New" : fontNames[id]) : name;
    usedFonts.add(n);
    return n;
  };
  /** Text properties of a run or a style. */
  const typeProps = (x: Partial<Run>) =>
    [
      x.font && `style:font-name="${esc(face(x.font))}"`,
      x.size && `fo:font-size="${pt(x.size)}"`,
      x.color && `fo:color="${x.color}"`,
      x.caps === "upper" && `fo:text-transform="uppercase"`,
      x.caps === "small" && `fo:font-variant="small-caps"`,
      x.italic !== undefined && `fo:font-style="${x.italic ? "italic" : "normal"}"`,
      x.bold !== undefined && `fo:font-weight="${x.bold ? "bold" : "normal"}"`,
      x.underline && `style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"`,
    ].filter(Boolean) as string[];
  const ALIGN = { left: "start", center: "center", right: "end", justify: "justify" } as const;
  /** Paragraph properties of a look: only what it says, over the layout's. */
  const shape = (look: Look) => {
    const sz = look.size ?? size;
    return {
      ...(look.leading ? { "fo:line-height": pt(look.leading * sz) } : sz * 1.15 > l.leading ? { "fo:line-height": pt(sz * 1.25) } : {}),
      ...(look.align && { "fo:text-align": ALIGN[look.align] }),
      ...(look.spaceBefore !== undefined && { "fo:margin-top": pt(look.spaceBefore) }),
      ...(look.spaceAfter !== undefined && { "fo:margin-bottom": pt(look.spaceAfter) }),
      ...(look.inset && { "fo:margin-left": pt(look.inset * sz), "fo:margin-right": pt(look.inset * sz) }),
      ...(look.indent !== undefined && { "fo:text-indent": pt(look.indent * sz) }),
      ...(look.left !== undefined && { "fo:margin-left": `${look.left}cm` }),
      ...(look.right !== undefined && { "fo:margin-right": `${look.right}cm` }),
      ...(look.firstLine !== undefined && { "fo:text-indent": `${look.firstLine}cm` }),
      ...(look.newPage && { "fo:break-before": "page" }),
    } as Record<string, string>;
  };
  const attrs = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(" ");
  /** A named style in the layout's terms with a look laid over it: one attribute each. */
  const over = (base: string, look: Look) => {
    const o: Record<string, string> = {};
    for (const [, k, v] of base.matchAll(/([\w:-]+)="([^"]*)"/g)) o[k] = v;
    return attrs({ ...o, ...shape(look) });
  };
  const paraStyleName = (id: string) => `NP_${custom.findIndex((s) => s.id === id) + 1}`;
  const charStyleName = (id: string) => `NC_${custom.findIndex((s) => s.id === id) + 1}`;

  const para = (parent: string, o: { align?: Paragraph["align"]; master?: string; pageNumber?: number; marginTop?: number; direct?: Paragraph["direct"]; tall?: number } = {}) => {
    if (!o.align && !o.master && o.marginTop === undefined && !o.direct && !o.tall) return parent;
    const props = attrs({
      ...(o.tall && { "fo:line-height": pt(o.tall) }),
      ...(o.direct && shape(o.direct)),
      ...(o.align && { "fo:text-align": ALIGN[o.align] }),
      ...(o.marginTop !== undefined && { "fo:margin-top": pt(o.marginTop) }),
      ...(o.pageNumber && { "style:page-number": String(o.pageNumber) }),
    });
    const stops = o.direct?.tabs ? `<style:tab-stops>${o.direct.tabs.map((s) => `<style:tab-stop style:position="${s.at}cm" style:type="${s.kind}"/>`).join("")}</style:tab-stops>` : "";
    return auto("paragraph", parent, props || stops ? `<style:paragraph-properties ${props}>${stops}</style:paragraph-properties>` : "", o.master ? ` style:master-page-name="${o.master}"` : "");
  };

  /* ---- Pictures, footnotes, runs ---- */
  const files: Zippable = {};
  const manifest: { path: string; type: string }[] = [];
  const pictures = new Map<string, { path: string; w: number; h: number }>();
  let frames = 0;
  const frame = (path: string, w: number, h: number, alt: string, anchor: "as-char" | "paragraph" = "as-char") => {
    frames++;
    const style = auto("graphic", "Graphics", `<style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline" style:horizontal-pos="center" style:horizontal-rel="paragraph"/>`);
    return `<draw:frame draw:style-name="${style}" draw:name="Picture ${frames}" text:anchor-type="${anchor}" svg:width="${pt(w)}" svg:height="${pt(h)}" draw:z-index="0"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>${alt ? `<svg:title>${esc(alt)}</svg:title>` : ""}</draw:frame>`;
  };
  const picture = (srcUrl: string, alt: string): string | null => {
    let known = pictures.get(srcUrl);
    if (!known) {
      const pic = pictureData(srcUrl);
      if (!pic || pic.type === "other" || !pic.width || !pic.height) return null;
      const path = `Pictures/pic-${pictures.size + 1}.${pic.type}`;
      files[path] = [pic.bytes, { level: 0 }];
      manifest.push({ path, type: MIME[pic.type] });
      // Never wider than the text, never taller than half the text block, never past its own size at 150 dpi.
      const box = fit(pic, textW, textH * 0.5, 150 / 72);
      known = { path, w: box.width, h: box.height };
      pictures.set(srcUrl, known);
    }
    return frame(known.path, known.w, known.h, alt);
  };

  let notes = 0;
  const runs = (rs: Run[]) =>
    rs
      .map((r) => {
        if (r.note !== undefined) {
          notes++;
          return `<text:note text:id="ftn${notes}" text:note-class="footnote"><text:note-citation>${notes}</text:note-citation><text:note-body><text:p text:style-name="Footnote">${text(r.note)}</text:p></text:note-body></text:note>`;
        }
        const marks = [
          ...typeProps({ ...r, underline: r.underline || !!r.href }),
          r.strike && `style:text-line-through-style="solid"`,
          r.highlight && `fo:background-color="#ffff00"`,
          r.sup && `style:text-position="super 58%"`,
          r.sub && `style:text-position="sub 58%"`,
        ].filter(Boolean);
        let t = text(r.text);
        if (marks.length || r.cstyle) t = `<text:span text:style-name="${!marks.length ? charStyleName(r.cstyle!) : auto("text", r.cstyle ? charStyleName(r.cstyle) : null, `<style:text-properties ${marks.join(" ")}/>`)}">${t}</text:span>`;
        if (r.href) t = `<text:a xlink:type="simple" xlink:href="${esc(r.href)}">${t}</text:a>`;
        return t;
      })
      .join("");

  /* ---- The body ---- */
  const body: string[] = [];
  // The page break the next block opens with (a master page on its paragraph style), with the page number to restart at.
  let pending: { master: string; pageNumber?: number; marginTop?: number } | null = null;
  const take = () => {
    const p = pending;
    pending = null;
    return p ?? {};
  };
  /** A paragraph; `style` is a named style, varied for alignment or a page break. */
  const p = (style: string, inner: string, align?: Paragraph["align"], more: { direct?: Paragraph["direct"]; tall?: number } = {}) =>
    `<text:p text:style-name="${para(style, { align, ...more, ...take() })}">${inner}</text:p>`;
  /** What was set by hand on a paragraph; words taller than its line open it up. */
  const byHand = (q: Paragraph) => {
    const most = Math.max(0, ...q.runs.map((r) => r.size ?? styles.find((s) => s.id === r.cstyle)?.size ?? 0));
    return { direct: q.direct, ...(most * 1.15 > l.leading && { tall: most * 1.25 }) };
  };
  /** Tables and lists cannot carry a page break: an empty paragraph does. */
  const flushBreak = () => {
    if (pending) body.push(p("Standard", ""));
  };

  const sceneBreak = (mark = l.sceneBreak) => body.push(p("Scene_20_Break", text(mark)));

  let tables = 0;
  /** A scene's blocks; returns nothing, pushes onto the body. */
  const blocks = (ps: Paragraph[], firstFlush: boolean) => {
    let first = firstFlush;
    let i = 0;
    const isList = (q: Paragraph) => q.style === "bullet" || q.style === "ordered";
    const listPara = (q: Paragraph) => `<text:p text:style-name="${para("List_20_Contents", { align: q.align, ...byHand(q) })}">${runs(q.runs)}</text:p>`;
    /** One ODF list from here, items left open so further paragraphs and nested lists go inside them. */
    const list = (depth: number, named: boolean): string => {
      const style = ps[i].style;
      const marker = ps[i].marker;
      let xml = `<text:list${named ? ` text:style-name="${listStyleName(ps[i])}"` : ""}>`;
      let open = false;
      while (i < ps.length && isList(ps[i]) && (ps[i].depth ?? 0) >= depth) {
        const q = ps[i];
        if ((q.depth ?? 0) > depth) {
          // A nested list belongs to the item before it (or to an item of its own when there is none).
          if (!open) xml += "<text:list-item>";
          open = true;
          xml += list(depth + 1, false);
          continue;
        }
        if ((q.style !== style || q.marker !== marker) && !q.cont) break; // another kind of list starts here
        if (open && q.cont) xml += listPara(q);
        else {
          const start = q.style === "ordered" && q.num && q.num !== 1 && !open ? ` text:start-value="${q.num}"` : "";
          xml += `${open ? "</text:list-item>" : ""}<text:list-item${start}>${listPara(q)}`;
          open = true;
        }
        i++;
      }
      return xml + (open ? "</text:list-item>" : "") + "</text:list>";
    };
    while (i < ps.length) {
      const q = ps[i];
      if (isList(q)) {
        flushBreak();
        body.push(list(q.depth ?? 0, true));
        first = false;
        continue;
      }
      i++;
      if (q.style === "break") {
        sceneBreak();
        first = true;
      } else if (q.picture) {
        const pic = picture(q.picture.src, q.picture.alt);
        body.push(pic ? p("Picture", pic) : p("Picture", `<text:span text:style-name="${auto("text", null, `<style:text-properties fo:font-style="italic"/>`)}">[${text(q.picture.alt)}]</text:span>`));
        first = false;
      } else if (q.table) {
        flushBreak();
        tables++;
        const cols = Math.max(...q.table.rows.map((r) => r.length));
        const tstyle = auto("table", null, `<style:table-properties style:width="${pt(textW)}" table:align="margins" fo:margin-top="${pt(l.leading / 2)}" fo:margin-bottom="${pt(l.leading / 2)}"/>`);
        const cstyle = auto("table-column", null, `<style:table-column-properties style:column-width="${pt(textW / cols)}"/>`);
        const cell = auto("table-cell", null, `<style:table-cell-properties fo:padding="2pt" fo:border="0.5pt solid #999999"/>`);
        const row = (r: Run[][], head: boolean) =>
          `<table:table-row>${Array.from({ length: cols }, (_, ci) => `<table:table-cell table:style-name="${cell}" office:value-type="string"><text:p text:style-name="${head ? "Table_20_Heading" : "Table_20_Contents"}">${runs(r[ci] ?? [])}</text:p></table:table-cell>`).join("")}</table:table-row>`;
        const [head, ...rest] = q.table.header ? q.table.rows : [undefined, ...q.table.rows];
        body.push(
          `<table:table table:name="Table${tables}" table:style-name="${tstyle}"><table:table-column table:style-name="${cstyle}" table:number-columns-repeated="${cols}"/>${head ? `<table:table-header-rows>${row(head, true)}</table:table-header-rows>` : ""}${rest.map((r) => row(r!, false)).join("")}</table:table>`,
        );
        first = false;
      } else if (q.style === "h2" || q.style === "h3") {
        const n = q.style === "h2" ? 2 : 3;
        body.push(`<text:h text:style-name="${para(`Heading_20_${n}`, { align: q.align, direct: q.direct, ...take() })}" text:outline-level="${Math.min(LEVELS, deep + n - 1)}">${runs(q.runs)}</text:h>`);
        first = true;
      } else if (q.style === "quote") {
        body.push(p("Quotations", runs(q.runs), q.align, byHand(q)));
        first = false;
      } else if (plain(q) || q.runs.some((r) => r.note !== undefined)) {
        const own = q.styleId && custom.some((s) => s.id === q.styleId);
        body.push(p(own ? paraStyleName(q.styleId!) : l.indent > 0 && l.flushFirst && first ? "First_20_Paragraph" : "Text_20_body", runs(q.runs), q.align, byHand(q)));
        first = false;
      }
    }
  };

  /* ---- Cover and title page ---- */
  if (cover) {
    // The whole page, kept at the cover's 5:8 proportions.
    const edge = 10 * PT_PER_MM;
    const w = Math.min(W - 2 * edge, ((H - 2 * edge) * 1600) / 2560);
    files["Pictures/cover.jpg"] = [cover, { level: 0 }];
    manifest.push({ path: "Pictures/cover.jpg", type: "image/jpeg" });
    body.push(`<text:p text:style-name="${para("Picture", { master: "Cover" })}">${frame("Pictures/cover.jpg", w, (w * 2560) / 1600, src.title)}</text:p>`);
  }
  if (l.titlePage) {
    let started = false;
    const centred = (style: string, s: string, marginTop?: number) => {
      // The title page's first paragraph opens its page.
      const master = started ? undefined : "Title_20_Page";
      started = true;
      body.push(`<text:p text:style-name="${para(style, { master, marginTop })}">${text(s)}</text:p>`);
    };
    if (l.runningHead === "manuscript") {
      centred("Title_20_Page_20_Header", `${src.author}\t${labels.aboutWords(roundedWords(src.words))}`);
      centred("Title", src.title.toUpperCase(), textH / 2 - 3 * l.leading);
      if (src.author) centred("Subtitle", `${labels.by} ${src.author}`);
    } else {
      if (!mono && src.author) centred("Subtitle", src.author.toUpperCase(), textH * 0.3);
      centred("Title", mono ? src.title.toUpperCase() : src.title, !mono && src.author ? undefined : textH * 0.3);
      if (mono && src.author) centred("Subtitle", src.author);
      if (grid) {
        const chars = countChars(src.chapters.flatMap((c) => c.scenes.flatMap((s) => s.paragraphs.map(plain))));
        centred("Subtitle", labels.charsAndCartelle(chars, Math.ceil(cartelle(chars))), textH * 0.4);
      }
    }
  }
  const front = body.length > 0;
  // Page numbers for the contents come from the same layout set as a PDF; without it they are left to the word processor.
  let pages: ContentsEntry[] | undefined;
  if (l.toc)
    try {
      await (await import("./manuscriptPdf")).manuscriptPdf(source, l, labels, (e) => (pages = e));
    } catch {
      pages = undefined;
    }

  /* ---- Chapters ---- */
  let firstPage = true;
  const chapterTop = (part: boolean) => textH * (part && l.partPage ? Math.max(0.38, l.chapter.drop) : l.chapter.drop);
  // The bibliography closes the book, before the acknowledgements, on a page of its own, with a hanging indent.
  const bib = bibliography(src, src.cited ?? []);
  const bibAt = bib.length ? bibliographyAt(src.chapters) : -1;
  const bibTitle = src.noteLabels?.bibliography ?? "Bibliography";
  const writeBibliography = () => {
    pending = { master: "Chapter", marginTop: textH * l.chapter.drop };
    body.push(`<text:h text:style-name="${para("Heading_20_1", take())}" text:outline-level="1">${text(bibTitle)}</text:h>`);
    for (const b of bib) body.push(p("Bibliography_20_1", text(b)));
  };
  /** The contents as an index the word processor can refresh, already filled with the titles. */
  const writeContents = () => {
    const word = labels.contents || contentsWord(src.language);
    const entries = src.chapters.flatMap((c, i) => [...(i === bibAt ? [{ title: bibTitle, depth: 0 }] : []), ...(c.title ? [{ title: c.title, depth: c.depth }] : [])]);
    if (bibAt === src.chapters.length) entries.push({ title: bibTitle, depth: 0 });
    pending = { master: "Matter", marginTop: (textH * l.chapter.drop) / 2 };
    const template = (n: number) =>
      `<text:table-of-content-entry-template text:outline-level="${n}" text:style-name="Contents_20_${Math.min(n, 6)}"><text:index-entry-link-start/><text:index-entry-text/><text:index-entry-tab-stop style:type="right" style:leader-char="."/><text:index-entry-page-number/><text:index-entry-link-end/></text:table-of-content-entry-template>`;
    const start = pages?.map((e) => e.page);
    // The page break sits on an empty heading line: an index cannot open a page itself in every word processor.
    const title = para("Contents_20_Heading", take());
    body.push(
      `<text:p text:style-name="${title}">${text(word)}</text:p>`,
      `<text:table-of-content text:name="${esc(word)}" text:protected="true"><text:table-of-content-source text:outline-level="${deep}" text:use-outline-level="true" text:use-index-marks="false">${Array.from({ length: LEVELS }, (_, k) => template(k + 1)).join("")}</text:table-of-content-source><text:index-body>${entries
        .map((e, i) => `<text:p text:style-name="Contents_20_${Math.min(e.depth + 1, 6)}">${text(e.title)}<text:tab/>${start?.[i] ?? ""}</text:p>`)
        .join("")}</text:index-body></text:table-of-content>`,
    );
  };
  /** A dedication, an epigraph or a copyright page: no title, its own place on the page. */
  const matterPage = (ch: Chapter) => {
    const foot = ch.matter === "copyright";
    const ps = ch.scenes.flatMap((s) => s.paragraphs).filter((q) => plain(q) || q.picture || q.table || q.runs.length);
    // Copyright reads from the foot up: its lines are counted, about as wide as the text block holds.
    const lines = ps.reduce((n, q) => n + Math.max(1, Math.ceil((plain(q).length * size * 0.5) / textW)), 0);
    pending = { master: "Matter", marginTop: foot ? Math.max(0, textH - (lines + 1) * l.leading) : textH * 0.3 };
    for (const q of ps) {
      if (q.picture || q.table || q.style) blocks([q], true);
      else {
        const named = q.styleId && custom.some((s) => s.id === q.styleId);
        body.push(p(named ? paraStyleName(q.styleId!) : foot ? "Matter" : "Matter_20_Centered", runs(q.runs), q.align, byHand(q)));
      }
    }
    flushBreak();
  };
  const tocAt = l.toc && src.chapters.some((c) => c.title) ? contentsAt(src.chapters) : -1;
  openings(src.chapters, l).forEach(({ chapter: ch, page: opens, part, own }, ci) => {
    if (ci === bibAt) writeBibliography();
    if (ci === tocAt) writeContents();
    if (ch.matter && !titledMatter(ch.matter)) return matterPage(ch);
    const level = ch.depth + 1;
    const title = ch.title ? text(ch.title) : "";
    if (opens || ci === bibAt) {
      pending = { master: "Chapter", marginTop: ch.title ? chapterTop(part && own) : undefined };
      // Numbers start at 1 on the first page of the text, after the cover, the title page and the front matter.
      if (firstPage && (front || ci > 0)) pending!.pageNumber = 1;
      firstPage = false;
      if (ch.title) body.push(`<text:h text:style-name="${para("Heading_20_1", take())}" text:outline-level="${level}">${title}</text:h>`);
    } else if (ch.title) {
      if (ch.separator) sceneBreak(ch.separator);
      body.push(`<text:h text:style-name="${para("Heading_20_1", { marginTop: l.leading * 2 })}" text:outline-level="${level}">${title}</text:h>`);
    } else if (ch.separator !== undefined || l.sceneBreak) sceneBreak(ch.separator);
    ch.scenes.forEach((scene, si) => {
      const turn = si > 0 && !!scene.page;
      if (turn) pending = { master: "Standard" };
      if (scene.titled) {
        if (si > 0 && !turn && scene.separator) sceneBreak(scene.separator);
        body.push(p("Scene_20_Title", text(scene.title)));
      } else if (si > 0 && !turn) sceneBreak(scene.separator);
      blocks(scene.paragraphs, true);
    });
  });
  if (l.end) body.push(p("Text_20_body", ""), p("Scene_20_Break", text(l.end)));
  if (bibAt === src.chapters.length) writeBibliography();
  flushBreak();

  /* ---- content.xml ---- */
  const contentXml = () => `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS} office:version="1.3">
${fontDecls}
<office:automatic-styles>
${[...autos.values()].map((a) => a.xml).join("\n")}
</office:automatic-styles>
<office:body>
<office:text>
<text:sequence-decls><text:sequence-decl text:display-outline-level="0" text:name="Table"/><text:sequence-decl text:display-outline-level="0" text:name="Drawing"/></text:sequence-decls>
${body.join("\n")}
</office:text>
</office:body>
</office:document-content>
`;

  /* ---- styles.xml: named styles, page layouts, running heads ---- */
  const lineH = `fo:line-height="${pt(l.leading)}"`;
  const align = l.align === "justify" ? "justify" : "start";
  const keep = l.widows ? ` fo:widows="2" fo:orphans="2"` : ` fo:widows="0" fo:orphans="0"`;
  const spaced = l.indent === 0;
  const chapterSize = size * l.chapter.scale;
  const chapterLine = l.chapter.scale > 1.15 ? Math.max(l.leading, chapterSize * 1.2) : l.leading;
  const styleXml = (name: string, display: string, parent: string | null, pprops: string, tprops = "", extra = "") =>
    `<style:style style:name="${name}" style:display-name="${display}" style:family="paragraph"${parent ? ` style:parent-style-name="${parent}"` : ""}${extra}><style:paragraph-properties ${pprops}/>${tprops ? `<style:text-properties ${tprops}/>` : ""}</style:style>`;
  const bodyLook = styleLook(styles, "body");
  const said = (id: string) => styles.find((s) => s.id === id);
  const bodyType = typeProps(typeOf(bodyLook)).join(" ");
  const bodyProps = `${lineH} fo:text-align="${align}" fo:text-indent="${pt(l.indent * size)}" fo:margin-top="0pt" fo:margin-bottom="${spaced ? pt(l.leading) : "0pt"}"${keep}`;
  const join = (...x: string[]) => {
    const o: Record<string, string> = {};
    for (const part of x) for (const [, k, v] of part.matchAll(/([\w:-]+)="([^"]*)"/g)) o[k] = v;
    return attrs(o);
  };
  const named = [
    styleXml("Standard", "Standard", null, `${lineH} fo:margin-top="0pt" fo:margin-bottom="0pt"`),
    styleXml("Text_20_body", "Text Body", "Standard", over(bodyProps, bodyLook), `${bodyType ? `${bodyType} ` : ""}${l.hyphenate ? `fo:hyphenate="true" fo:hyphenation-remain-char-count="2" fo:hyphenation-push-char-count="2"` : `fo:hyphenate="false"`}`, ` style:class="text"`),
    styleXml("First_20_Paragraph", "First Paragraph", "Text_20_body", `fo:text-indent="${pt(bodyLook.indent !== undefined ? bodyLook.indent * (bodyLook.size ?? size) : 0)}"`, "", ` style:next-style-name="Text_20_body" style:class="text"`),
    styleXml("Heading", "Heading", "Standard", `fo:keep-with-next="always"`, "", ` style:next-style-name="Text_20_body" style:class="text"`),
    styleXml(
      "Heading_20_1",
      "Heading 1",
      "Heading",
      `fo:line-height="${pt(chapterLine)}" fo:text-align="${l.chapter.align === "left" ? "start" : "center"}" fo:margin-top="0pt" fo:margin-bottom="${pt(l.leading)}"`,
      `fo:font-size="${pt(chapterSize)}" fo:font-weight="${!mono && l.chapter.scale <= 1.15 ? "bold" : "normal"}"${l.chapter.uppercase ? ` fo:text-transform="uppercase"` : ""}`,
      ` style:next-style-name="First_20_Paragraph" style:default-outline-level="1" style:class="text"`,
    ),
    ...[2, 3].map((n) =>
      styleXml(`Heading_20_${n}`, `Heading ${n}`, "Heading", over(`${lineH} fo:text-align="start" fo:margin-top="${pt(l.leading)}" fo:margin-bottom="0pt"`, styleLook(styles, `h${n - 1}`)), join(`fo:font-weight="bold"${n === 3 ? ` fo:font-style="italic"` : ""}`, ...typeProps(typeOf(styleLook(styles, `h${n - 1}`)))), ` style:next-style-name="First_20_Paragraph" style:default-outline-level="${n}" style:class="text"`),
    ),
    styleXml("Quotations", "Quotations", "Standard", over(`${lineH} fo:margin-left="${mm(12.7)}" fo:margin-right="${mm(12.7)}" fo:text-indent="0pt" fo:text-align="${align}"`, said("quote") ? styleLook(styles, "quote") : { leading: bodyLook.leading, size: bodyLook.size }), typeProps(typeOf(styleLook(styles, "quote"))).join(" "), ` style:class="html"`),
    styleXml("List_20_Contents", "List Contents", "Standard", over(`${lineH} fo:text-align="${align}"`, { leading: bodyLook.leading, size: bodyLook.size }), bodyType, ` style:class="list"`),
    styleXml("Scene_20_Break", "Scene Break", "Standard", `${lineH} fo:text-align="center" fo:margin-top="${pt(l.leading / 2)}" fo:margin-bottom="${pt(l.leading / 2)}" fo:keep-with-next="always"`, "", ` style:next-style-name="First_20_Paragraph" style:class="text"`),
    styleXml("Scene_20_Title", "Scene Title", "Heading", `${lineH} fo:text-align="${l.chapter.align === "left" ? "start" : "center"}" fo:margin-top="${pt(l.leading)}" fo:margin-bottom="${pt(l.leading)}"`, `fo:font-weight="bold"`, ` style:next-style-name="First_20_Paragraph" style:class="text"`),
    styleXml("Matter", "Matter", "Standard", lineH, bodyType, ` style:class="text"`),
    styleXml("Matter_20_Centered", "Matter Centered", "Matter", `fo:text-align="center"`, "", ` style:class="text"`),
    ...(l.toc
      ? [
          styleXml("Contents_20_Heading", "Contents Heading", "Standard", `fo:line-height="${pt(chapterLine)}" fo:text-align="${l.chapter.align === "left" ? "start" : "center"}" fo:margin-bottom="${pt(l.leading)}"`, `fo:font-size="${pt(chapterSize)}"${l.chapter.uppercase ? ` fo:text-transform="uppercase"` : ""}`, ` style:class="index"`),
          ...[1, 2, 3, 4, 5, 6].map(
            (n) =>
              `<style:style style:name="Contents_20_${n}" style:display-name="Contents ${n}" style:family="paragraph" style:parent-style-name="Standard" style:class="index"><style:paragraph-properties ${lineH} fo:margin-left="${pt((n - 1) * size * 1.5)}"><style:tab-stops><style:tab-stop style:position="${pt(textW - (n - 1) * size * 1.5)}" style:type="right" style:leader-style="dotted" style:leader-text="."/></style:tab-stops></style:paragraph-properties></style:style>`,
          ),
        ]
      : []),
    // The writer's own styles, by name.
    ...custom.map((s) => {
      if (s.kind === "character") {
        const t = typeProps(typeOf(s)).join(" ");
        return `<style:style style:name="${charStyleName(s.id)}" style:display-name="${esc(s.name || s.id)}" style:family="text">${t ? `<style:text-properties ${t}/>` : ""}</style:style>`;
      }
      return styleXml(paraStyleName(s.id), esc(s.name || s.id), "Text_20_body", attrs(shape(styleLook(styles, s.id))), typeProps(typeOf(styleLook(styles, s.id))).join(" "), ` style:class="text"`);
    }),
    styleXml("Picture", "Picture", "Standard", `fo:line-height="100%" fo:text-align="center" fo:margin-top="${pt(l.leading / 2)}" fo:margin-bottom="${pt(l.leading / 2)}"`, "", ` style:class="extra"`),
    styleXml("Table_20_Contents", "Table Contents", "Standard", `fo:line-height="115%" fo:text-align="start"`, "", ` style:class="extra"`),
    styleXml("Table_20_Heading", "Table Heading", "Table_20_Contents", `fo:text-align="start"`, `fo:font-weight="bold"`, ` style:class="extra"`),
    styleXml("Footnote", "Footnote", "Standard", `fo:line-height="115%" fo:margin-left="5mm" fo:text-indent="-5mm"`, `fo:font-size="${pt(size * 0.85)}"`, ` style:class="extra"`),
    styleXml("Bibliography_20_1", "Bibliography 1", "Standard", `${lineH} fo:margin-left="${mm(12.7)}" fo:text-indent="${mm(-12.7)}" fo:margin-bottom="${pt(l.leading / 2)}"`, "", ` style:class="index"`),
    styleXml("Title", "Title", "Standard", `fo:line-height="${pt(mono ? l.leading : Math.max(l.leading, size * 2.6))}" fo:text-align="center" fo:margin-bottom="${pt(l.leading)}"`, mono ? `fo:font-weight="bold"` : `fo:font-size="${pt(size * 2.2)}"`, ` style:next-style-name="Subtitle" style:class="chapter"`),
    styleXml("Subtitle", "Subtitle", "Standard", `${lineH} fo:text-align="center" fo:margin-bottom="${pt(l.leading)}"`, "", ` style:class="chapter"`),
    `<style:style style:name="Title_20_Page_20_Header" style:display-name="Title Page Header" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties ${lineH}><style:tab-stops><style:tab-stop style:position="${pt(textW)}" style:type="right"/></style:tab-stops></style:paragraph-properties></style:style>`,
    styleXml("Header", "Header", "Standard", `fo:line-height="100%"`, `fo:font-size="${pt(size * 0.85)}"`, ` style:class="extra"`),
    styleXml("Footer", "Footer", "Standard", `fo:line-height="100%"`, `fo:font-size="${pt(size * 0.85)}"`, ` style:class="extra"`),
    `<style:style style:name="Graphics" style:family="graphic"><style:graphic-properties text:anchor-type="as-char" svg:y="0pt" style:wrap="none" style:vertical-pos="top" style:vertical-rel="baseline"/></style:style>`,
  ];

  // Running heads and page numbers, as in the Word export.
  const surname = src.author.trim().split(/\s+/).pop() ?? "";
  const pageNo = `<text:page-number text:select-page="current">1</text:page-number>`;
  const hf = (alignment: "start" | "center" | "end", parts: string, kind: "Header" | "Footer") =>
    `<text:p text:style-name="${kind}_${alignment}">${parts}</text:p>`;
  const outside = (recto: boolean) => (recto || !l.mirror ? "end" : "start");
  const headFor = (recto: boolean) => {
    const ps: string[] = [];
    if (l.runningHead === "manuscript") ps.push(hf("end", `${text(`${surname ? `${surname} / ` : ""}${src.title.toUpperCase()} / `)}${pageNo}`, "Header"));
    if (l.runningHead === "book") ps.push(hf("center", text(recto ? src.title : src.author || src.title), "Header"));
    if (l.pageNumbers === "top-right") ps.push(hf("end", pageNo, "Header"));
    if (l.pageNumbers === "top-outside") ps.push(hf(outside(recto), pageNo, "Header"));
    return ps.join("");
  };
  const footFor = (recto: boolean) => {
    if (l.pageNumbers === "bottom-center") return hf("center", pageNo, "Footer");
    if (l.pageNumbers === "bottom-outside") return hf(outside(recto), pageNo, "Footer");
    return "";
  };
  const hasHead = l.runningHead !== "none" || l.pageNumbers.startsWith("top");
  const hasFoot = l.pageNumbers.startsWith("bottom");
  for (const kind of ["Header", "Footer"] as const)
    for (const a of ["start", "center", "end"] as const) named.push(`<style:style style:name="${kind}_${a}" style:family="paragraph" style:parent-style-name="${kind}"><style:paragraph-properties fo:text-align="${a}"/></style:style>`);

  // The text block stays where the layout puts it: the head and foot sit inside the top and bottom margins.
  const band = (edge: number) => Math.max(0, edge / 2);
  const pageLayout = (name: string, usage: string, frame = true) => {
    const t = frame && hasHead ? band(top) : top;
    const b = frame && hasFoot ? band(bottom) : bottom;
    const headStyle = frame && hasHead ? `<style:header-style><style:header-footer-properties fo:min-height="0pt" fo:margin-bottom="${pt(Math.max(0, top - t - size))}"/></style:header-style>` : "<style:header-style/>";
    const footStyle = frame && hasFoot ? `<style:footer-style><style:header-footer-properties fo:min-height="0pt" fo:margin-top="${pt(Math.max(0, bottom - b - size))}"/></style:footer-style>` : "<style:footer-style/>";
    return `<style:page-layout style:name="${name}" style:page-usage="${usage}"><style:page-layout-properties fo:page-width="${mm(l.page.width)}" fo:page-height="${mm(l.page.height)}" style:print-orientation="portrait" fo:margin-top="${pt(t)}" fo:margin-bottom="${pt(b)}" fo:margin-left="${pt(inner)}" fo:margin-right="${pt(outer)}" style:writing-mode="lr-tb"><style:footnote-sep style:width="0.5pt" style:distance-before-sep="${pt(size / 2)}" style:distance-after-sep="${pt(size / 2)}" style:line-style="solid" style:adjustment="left" style:rel-width="25%" style:color="#000000"/></style:page-layout-properties>${headStyle}${footStyle}</style:page-layout>`;
  };
  const usage = l.mirror ? "mirrored" : "all";
  // A chapter that starts on a right-hand page: LibreOffice adds the blank page before it.
  const chapterUsage = l.chapter.start === "recto" && l.mirror ? "right" : usage;
  const edgeMm = 10;
  const layouts = [
    pageLayout("pmStandard", usage),
    pageLayout("pmChapter", chapterUsage),
    pageLayout("pmTitle", usage, false),
    `<style:page-layout style:name="pmCover" style:page-usage="all"><style:page-layout-properties fo:page-width="${mm(l.page.width)}" fo:page-height="${mm(l.page.height)}" fo:margin-top="${mm(edgeMm)}" fo:margin-bottom="0mm" fo:margin-left="${mm(edgeMm)}" fo:margin-right="${mm(edgeMm)}"/><style:header-style/><style:footer-style/></style:page-layout>`,
  ];
  // A band with nothing in it still holds one empty paragraph: its height stays the same on every page.
  const region = (tag: "header" | "footer", right: string, left: string, on: boolean) => {
    if (!on) return "";
    const empty = `<text:p text:style-name="${tag === "header" ? "Header" : "Footer"}"/>`;
    return `<style:${tag}>${right || empty}</style:${tag}>${l.mirror ? `<style:${tag}-left>${left || empty}</style:${tag}-left>` : ""}`;
  };
  const masters = [
    `<style:master-page style:name="Standard" style:page-layout-name="pmStandard">${region("header", headFor(true), headFor(false), hasHead)}${region("footer", footFor(true), footFor(false), hasFoot)}</style:master-page>`,
    // A chapter's first page has no running head; its page number stays at the foot, as in Word.
    `<style:master-page style:name="Chapter" style:page-layout-name="pmChapter" style:next-style-name="Standard">${region("header", "", "", hasHead)}${region("footer", footFor(true), footFor(false), hasFoot)}</style:master-page>`,
    `<style:master-page style:name="Title_20_Page" style:display-name="Title Page" style:page-layout-name="pmTitle" style:next-style-name="Standard"/>`,
    // Copyright, dedication, contents: no running head, no number.
    `<style:master-page style:name="Matter" style:page-layout-name="pmTitle"/>`,
    `<style:master-page style:name="Cover" style:page-layout-name="pmCover" style:next-style-name="Title_20_Page"/>`,
  ];

  const pitch = (f: string) => (f === "Courier New" ? ` style:font-family-generic="modern" style:font-pitch="fixed"` : ` style:font-pitch="variable"`);
  const fontDecls = `<office:font-face-decls>${[...new Set([font, ...usedFonts])].map((f) => `<style:font-face style:name="${esc(f)}" svg:font-family="'${esc(f)}'"${f === font && !mono ? ` style:font-family-generic="roman"` : ""}${pitch(f)}/>`).join("")}</office:font-face-decls>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS} office:version="1.3">
${fontDecls}
<office:styles>
<style:default-style style:family="paragraph"><style:paragraph-properties fo:hyphenation-ladder-count="no-limit" style:writing-mode="page" style:tab-stop-distance="1.25cm"/><style:text-properties style:font-name="${esc(font)}" fo:font-size="${pt(size)}" ${languageAttrs(src.language)} style:font-name-asian="${esc(font)}" style:font-name-complex="${esc(font)}"/></style:default-style>
<style:default-style style:family="graphic"><style:graphic-properties style:wrap="none"/></style:default-style>
${named.join("\n")}
${listStyles()}
<text:notes-configuration text:note-class="footnote" text:citation-body-style-name="Footnote_20_Symbol" style:num-format="1" text:start-value="0" text:footnotes-position="page" text:start-numbering-at="document"/>
<style:style style:name="Footnote_20_Symbol" style:display-name="Footnote Symbol" style:family="text"/>
</office:styles>
<office:automatic-styles>
${layouts.join("\n")}
</office:automatic-styles>
<office:master-styles>
${masters.join("\n")}
</office:master-styles>
</office:document-styles>
`;

  const now = new Date().toISOString().replace(/\.\d+Z$/, "");
  const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta ${NS} office:version="1.3">
<office:meta>
<meta:generator>Nonpaper</meta:generator>
<dc:title>${esc(src.title)}</dc:title>
${src.author ? `<meta:initial-creator>${esc(src.author)}</meta:initial-creator>\n<dc:creator>${esc(src.author)}</dc:creator>\n` : ""}<dc:language>${esc(src.language)}</dc:language>
<meta:creation-date>${now}</meta:creation-date>
<dc:date>${now}</dc:date>
<meta:document-statistic meta:word-count="${src.words}" meta:table-count="${tables}" meta:image-count="${frames}"/>
</office:meta>
</office:document-meta>
`;
  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/>
<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
${manifest.map((f) => `<manifest:file-entry manifest:full-path="${f.path}" manifest:media-type="${f.type}"/>`).join("\n")}
</manifest:manifest>
`;

  // The mimetype must be the first entry, stored without compression.
  return zipSync(
    {
      mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
      "content.xml": strToU8(contentXml()),
      "styles.xml": strToU8(stylesXml),
      "meta.xml": strToU8(meta),
      ...files,
      "META-INF/manifest.xml": strToU8(manifestXml),
    },
    { level: 9 },
  );
}
