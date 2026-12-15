import { defaultStyles, isBuiltIn, type TypeStyle } from "../editor/styles";
import { fontIds, fontNames, partOwnPage, type FontId, type PrintLayout } from "./layout";
import { sectionTypesOf } from "../project/sections";
import { resolvePlaceholders } from "./placeholders";
import type { Matter } from "../data/sample";
import { TAB_CM, titledMatter, type Chapter, type ExportSource, type Look, type Paragraph, type Replacement, type Run, type Scene } from "./source";

/**
 * Between the manuscript and the formats: replacements, the writer's typographic styles, and where
 * parts, chapters and the pages around the book start. Every prose format goes through `compile`.
 */

/* ---------- Find and replace ---------- */

/** Applies the replacements to a text cut into pieces (its runs), also where a match crosses from one to the next. */
export function replaceAcross(pieces: string[], reps: Replacement[]): string[] {
  let out = pieces;
  for (const { find, replace } of reps) {
    if (!find) continue;
    const whole = out.join("");
    if (!whole.includes(find)) continue;
    const next = out.map(() => "");
    const starts: number[] = [];
    out.reduce((at, p) => (starts.push(at), at + p.length), 0);
    // Pieces are never empty where text is: the last one starting at or before a position holds it.
    const pieceAt = (pos: number) => {
      let i = starts.length - 1;
      while (i > 0 && !(starts[i] <= pos && out[i].length)) i--;
      return i;
    };
    let pos = 0;
    while (pos < whole.length) {
      const hit = whole.indexOf(find, pos);
      const end = hit < 0 ? whole.length : hit;
      for (let k = pos; k < end; ) {
        const i = pieceAt(k);
        const stop = Math.min(end, starts[i] + out[i].length);
        next[i] += whole.slice(k, stop);
        k = stop;
      }
      if (hit < 0) break;
      next[pieceAt(hit)] += replace;
      pos = hit + find.length;
    }
    out = next;
  }
  return out;
}

const replaceRuns = (runs: Run[], reps: Replacement[]): Run[] => {
  const texts = replaceAcross(runs.map((r) => r.text), reps);
  return runs
    .map((r, i) => ({ ...r, text: texts[i], ...(r.note !== undefined && { note: replaceAcross([r.note], reps)[0] }) }))
    .filter((r, i) => r.text || r.note !== undefined || !runs[i].text);
};

/** The same on the editor's HTML, for formats made from it (Markdown). */
export function replaceInHtml(html: string, reps: Replacement[] = [], placeholders?: (text: string) => Replacement[]): string {
  if (!reps.some((r) => r.find) && !(placeholders && html.includes("&lt;$"))) return html;
  const all = (text: string) => [...(placeholders?.(text) ?? []), ...reps];
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const blocks = [...doc.body.querySelectorAll("p, h1, h2, h3, h4, h5, h6, td, th, li")].filter((b) => !b.querySelector("p"));
  for (const b of blocks) {
    const nodes: Text[] = [];
    const walk = (n: Node) => {
      if (n.nodeType === Node.TEXT_NODE) nodes.push(n as Text);
      else n.childNodes.forEach(walk);
    };
    walk(b);
    const texts = replaceAcross(nodes.map((n) => n.data), all(nodes.map((n) => n.data).join("")));
    nodes.forEach((n, i) => (n.data = texts[i]));
  }
  for (const s of doc.body.querySelectorAll("sup[data-note]")) {
    const note = s.getAttribute("data-note") ?? "";
    s.setAttribute("data-note", replaceAcross([note], all(note))[0]);
  }
  return doc.body.innerHTML;
}

/* ---------- Styles ---------- */

const plainStyles = JSON.stringify;
/** What a style says even when the layout sets the type: emphasis and place, not fonts, sizes or colours. */
const meaning = (s: TypeStyle): TypeStyle => ({
  id: s.id,
  name: s.name,
  kind: s.kind,
  ...(s.bold !== undefined && { bold: s.bold }),
  ...(s.italic !== undefined && { italic: s.italic }),
  ...(s.underline && { underline: true }),
  ...(s.caps && { caps: s.caps }),
  ...(s.align && { align: s.align }),
  ...(s.inset && { inset: s.inset }),
  ...(s.indent === 0 && { indent: 0 }),
});

/**
 * The styles the export follows. A built-in style left as every project starts with it says nothing:
 * there the layout decides, so a book with no styles of its own prints exactly as its layout says.
 */
export function activeStyles(styles: TypeStyle[] | undefined, keep: boolean): TypeStyle[] {
  const initial = new Map(defaultStyles((k) => k).map((s) => [s.id, s]));
  return (styles ?? [...initial.values()])
    .map((s): TypeStyle => {
      const bare = { id: s.id, name: s.name, kind: s.kind };
      if (isBuiltIn(s.id)) return !keep || plainStyles(s) === plainStyles(initial.get(s.id)) ? bare : s;
      return keep ? s : meaning(s);
    })
    .filter((s) => !isBuiltIn(s.id) || Object.keys(s).length > 3);
}

const mapParagraphs = (src: ExportSource, fn: (p: Paragraph) => Paragraph): ExportSource => ({
  ...src,
  chapters: src.chapters.map((c) => ({ ...c, scenes: c.scenes.map((s) => ({ ...s, paragraphs: s.paragraphs.map(fn) })) })),
});

/**
 * What the section types say, written on every chapter and scene: whether the title shows, a page starts,
 * a mark goes before. `sceneTitles` is the layout's own choice, where a type makes none.
 */
export function placed(src: ExportSource, sceneTitles = false): ExportSource {
  const types = new Map(sectionTypesOf(src.sections).map((t) => [t.id, t]));
  const says = (id: string | undefined) => {
    const t = id ? types.get(id) : undefined;
    return { ...(t?.page !== undefined && { page: t.page }), ...(t?.separator !== undefined && { separator: t.separator }) };
  };
  return {
    ...src,
    chapters: src.chapters
      .map((c): Chapter => {
        if (c.matter) return c;
        const hidden = !!c.title && types.get(c.section ?? "")?.title === false;
        return {
          ...c,
          ...says(c.section),
          ...(hidden && { hidden, title: "" }),
          scenes: c.scenes
            .map((s) => ({ ...s, ...says(s.section), titled: !!s.title && (types.get(s.section ?? "scene")?.title ?? sceneTitles) }))
            // A folder set as a scene, with neither a title to show nor a text, leaves nothing on the page.
            .filter((s) => !s.folder || s.titled || s.paragraphs.length),
        };
      })
      .filter((c) => c.title || c.scenes.length),
  };
}

/** The manuscript ready for a format: placeholders worked out, sections placed, text replaced, `styles` those to follow, anything the layout overrides taken out. */
export function compile(source: ExportSource, keepStyles: boolean, sceneTitles = false): ExportSource & { styles: TypeStyle[] } {
  const src = placed(source.asTyped ? source : resolvePlaceholders(source), sceneTitles);
  const reps = (src.replacements ?? []).filter((r) => r.find);
  const styles = activeStyles(src.styles, keepStyles);
  const known = new Set(styles.map((s) => s.id));
  const run = (r: Run): Run => {
    const { font, size, color, cstyle, ...rest } = r;
    return { ...rest, ...(cstyle && known.has(cstyle) && { cstyle }), ...(keepStyles && { ...(font && { font }), ...(size && { size }), ...(color && { color }) }) };
  };
  const runs = (rs: Run[]) => (reps.length ? replaceRuns(rs, reps) : rs).map(run);
  const out = mapParagraphs(src, (p) => {
    const { styleId, direct, ...rest } = p;
    return {
      ...rest,
      runs: runs(p.runs),
      ...(p.table && { table: { ...p.table, rows: p.table.rows.map((r) => r.map(runs)) } }),
      ...(styleId && known.has(styleId) && { styleId }),
      ...(direct && keepStyles && { direct }),
    };
  });
  return { ...out, styles };
}

/** The id of the style that applies to a paragraph, as in the editor's style sheet. */
export const styleIdOf = (p: Paragraph): string =>
  p.styleId ?? (p.style === "h2" ? "h1" : p.style === "h3" ? "h2" : p.style === "quote" ? "quote" : "body");

const lookOnly = ({ id: _i, name: _n, kind: _k, ...look }: TypeStyle): Look => look;

/** The look of a style: body text under it (headings apart, as in the editor), its own choices over. */
export function styleLook(styles: TypeStyle[], id: string): Look {
  const find = (x: string) => styles.find((s) => s.id === x && s.kind === "paragraph");
  const own = find(id);
  const body = id === "h1" || id === "h2" || id === "h3" ? undefined : find("body");
  return { ...(body && lookOnly(body)), ...(own && lookOnly(own)) };
}

/** Everything the styles and the writer's hand say about a paragraph, beyond the layout. */
export function lookOf(styles: TypeStyle[], p: Paragraph): Look {
  const look = styleLook(styles, styleIdOf(p));
  // A list keeps its own place on the page: from the body style it takes only the type.
  if (p.style === "bullet" || p.style === "ordered") for (const k of ["align", "indent", "inset", "spaceBefore", "spaceAfter"] as const) delete look[k];
  return { ...look, ...p.direct, ...(p.align && { align: p.align }) };
}

const TYPE = ["font", "size", "bold", "italic", "underline", "color", "caps"] as const;
export const typeOf = (look: Look): Partial<Run> => {
  const out: Partial<Run> = {};
  for (const k of TYPE) if (look[k] !== undefined) (out as Record<string, unknown>)[k] = look[k];
  return out;
};

/** Runs with their character style and, with `look`, their paragraph's type worked out; marks set by hand win. */
export function dress(styles: TypeStyle[], runs: Run[], look: Look = {}): Run[] {
  const base = typeOf(look);
  return runs.map((r) => {
    const c = r.cstyle ? styles.find((s) => s.id === r.cstyle) : undefined;
    const { cstyle: _, ...own } = r;
    const out: Run = { ...base, ...(c && typeOf(lookOnly(c))), ...own };
    for (const k of ["bold", "italic", "underline"] as const) if (!out[k]) delete out[k];
    return out;
  });
}

/** A font that travels with the app, by the name the writer chose; undefined for the computer's own. */
export const bundledFont = (name: string | undefined): FontId | undefined =>
  name ? fontIds.find((f) => name.replace(/ (Variable|S)$/, "").toLowerCase() === fontNames[f].replace(/ S$/, "").toLowerCase()) : undefined;

/** The fonts the writer chose that no format can carry inside the file: the PDF uses the layout's instead. */
export function foreignFonts(src: ExportSource): string[] {
  const { styles, chapters } = compile(src, true);
  const names = new Set<string>();
  for (const c of chapters)
    for (const s of c.scenes)
      for (const p of s.paragraphs)
        for (const rs of p.table ? p.table.rows.flat() : [p.runs]) for (const r of dress(styles, rs, lookOf(styles, p))) if (r.font && r.text.trim() && !bundledFont(r.font)) names.add(r.font);
  return [...names];
}

/* ---------- Where things start ---------- */

export interface Opening {
  chapter: Chapter;
  /** Starts a new page. */
  page: boolean;
  /** A folder that holds chapters and no text. */
  part: boolean;
  /** Goes on a page of its own, alone. */
  own: boolean;
}

/** Which chapters open a page, for the paged formats. */
export function openings(chapters: Chapter[], l: PrintLayout): Opening[] {
  const own = partOwnPage(l);
  let prev: Opening | undefined;
  return chapters.map((chapter, i) => {
    const next = chapters[i + 1];
    const part = !!chapter.title && !chapter.matter && (chapter.level ? chapter.level === "part" : !chapter.scenes.length && !!next && !next.matter && next.depth > chapter.depth);
    // Alone on its page, unless it holds scenes of its own or its type says not to start one.
    const alone = part && own && chapter.page !== false;
    const page =
      i === 0 ||
      !!chapter.matter ||
      !!prev?.chapter.matter ||
      !!prev?.own ||
      (chapter.page ?? (prev?.part ? own && prev.chapter.page !== false : alone || ((!!chapter.title || !!chapter.hidden) && l.chapter.start !== "continue")));
    return (prev = { chapter, page, part, own: alone });
  });
}

/** The deepest chapter heading (1 = the top): headings inside the text come below it. */
export const deepest = (chapters: Chapter[]) => Math.min(6, Math.max(1, ...chapters.filter((c) => c.title).map((c) => c.depth + 1)));

/** Index, in the book, of the first block that comes after the table of contents. */
export function contentsAt(chapters: Chapter[]): number {
  const i = chapters.findIndex((c) => !c.matter || titledMatter(c.matter));
  return i < 0 ? chapters.length : i;
}

/** The heading of the contents, when the caller has no word for it. */
export const contentsWord = (language: string) => (language.startsWith("it") ? "Indice" : "Contents");

export interface ContentsEntry {
  title: string;
  depth: number;
  /** The number printed on the page, when known. */
  page?: string;
}

/* ---------- On screen: EPUB and HTML ---------- */

const cssName = (id: string) => id.replace(/[^\w-]/g, "");
const cssFont = (name: string) => `font-family: "${fontNames[bundledFont(name)!] ?? name.replace(/["\\]/g, "")}", serif`;

/**
 * A look as CSS. Sizes are relative to the body's (`base`, in points), so readers can still enlarge the text;
 * `body` leaves the size to them altogether.
 */
function declarations(look: Look, base: number, body = false): string[] {
  const em = (points: number) => `${(points / (body ? base : (look.size ?? base))).toFixed(2)}em`;
  return [
    look.font && cssFont(look.font),
    look.size && !body && `font-size: ${(look.size / base).toFixed(3)}em`,
    look.bold !== undefined && `font-weight: ${look.bold ? "bold" : "normal"}`,
    look.italic !== undefined && `font-style: ${look.italic ? "italic" : "normal"}`,
    look.underline && "text-decoration: underline",
    look.color && `color: ${look.color}`,
    look.caps === "upper" && "text-transform: uppercase",
    look.caps === "small" && "font-variant-caps: all-small-caps",
    look.align && `text-align: ${look.align}`,
    look.leading && `line-height: ${look.leading}`,
    look.spaceBefore !== undefined && `margin-top: ${em(look.spaceBefore)}`,
    look.spaceAfter !== undefined && `margin-bottom: ${em(look.spaceAfter)}`,
    look.indent !== undefined && `text-indent: ${look.indent}em`,
    look.inset && `margin-left: ${look.inset}em; margin-right: ${look.inset}em`,
    look.left !== undefined && `margin-left: ${look.left}cm`,
    look.right !== undefined && `margin-right: ${look.right}cm`,
    look.firstLine !== undefined && `text-indent: ${look.firstLine}cm`,
    look.newPage && "break-before: page",
  ].filter((d): d is string => !!d);
}

/** The size the writer's points are measured against: the body style's, or the 13 points of the page in the editor. */
const bodySize = (styles: TypeStyle[]) => styles.find((s) => s.id === "body")?.size ?? 13;

export function screenCss(styles: TypeStyle[]): string {
  const base = bodySize(styles);
  return styles
    .map((s) => {
      const d = declarations(lookOnly(s), base, s.id === "body").join("; ");
      if (!d) return "";
      const selector = s.kind === "character" ? `span.cs-${cssName(s.id)}` : s.id === "body" ? "section p" : s.id === "quote" ? "section blockquote p" : isBuiltIn(s.id) ? `section .inner.ps-${s.id}` : `section p.ps-${cssName(s.id)}`;
      return `${selector} { ${d}; }`;
    })
    .filter(Boolean)
    .join("\n");
}

/** The class and inline style of a paragraph, as attributes. */
export function paragraphAttrs(styles: TypeStyle[], p: Paragraph, classes: string[] = []): string {
  const id = styleIdOf(p);
  const cls = [...classes];
  if (p.style === "h2" || p.style === "h3" || (p.styleId && !isBuiltIn(p.styleId))) if (styles.some((s) => s.id === id)) cls.push(`ps-${cssName(id)}`);
  const d = declarations({ ...p.direct, ...(p.align && { align: p.align }) }, bodySize(styles)).map((x) => x.replace(": ", ":"));
  return `${cls.length ? ` class="${cls.join(" ")}"` : ""}${d.length ? ` style="${d.join("; ")}"` : ""}`;
}

/** Tabs on screen, where no stop can be kept: a gap as wide as the usual distance between two. */
export const screenTabs = (html: string) => html.replace(/\t/g, `<span style="display:inline-block;width:${TAB_CM}cm"> </span>`);

/** Words with their type set by hand or by a character style, around their HTML. */
export function typedSpan(styles: TypeStyle[], r: Run, html: string): string {
  const d = declarations({ ...(r.font && { font: r.font }), ...(r.size && { size: r.size }), ...(r.color && { color: r.color }) }, bodySize(styles)).join("; ").replace(/"/g, "'");
  return r.cstyle || d ? `<span${r.cstyle ? ` class="cs-${cssName(r.cstyle)}"` : ""}${d ? ` style="${d}"` : ""}>${html}</span>` : html;
}

/** The app's typefaces the text asks for: they travel inside an EPUB. */
export function bundledFontsIn(src: ExportSource & { styles: TypeStyle[] }): FontId[] {
  const ids = new Set<FontId>();
  const add = (name?: string) => {
    const id = bundledFont(name);
    if (id) ids.add(id);
  };
  for (const s of src.styles) add(s.font);
  for (const c of src.chapters) for (const s of c.scenes) for (const p of s.paragraphs) for (const rs of p.table ? p.table.rows.flat() : [p.runs]) for (const r of rs) add(r.font);
  return [...ids];
}

/** Untitled blocks join the chapter before them; a book that starts untitled gets a chapter called `start`. */
export function screenChapters(list: Chapter[], start: string): Chapter[] {
  const chapters: Chapter[] = [];
  for (const ch of list) {
    const prev = chapters[chapters.length - 1];
    // A chapter whose title is hidden still starts a page, where there are pages.
    const lead = { ...((ch.page ?? ch.hidden) && { page: true }), ...(ch.separator !== undefined && { separator: ch.separator }) };
    if (!ch.matter && !ch.title && prev && !prev.matter) prev.scenes.push(...ch.scenes.map((s, i) => (i ? s : { ...s, ...lead })));
    else chapters.push({ ...ch, title: ch.title || (ch.matter ? "" : start), scenes: [...ch.scenes] });
  }
  return chapters;
}

/** What goes before a scene on screen: its title, its mark, the line where a new page starts. `esc` writes text as markup. */
export function sceneLead(s: Scene, first: boolean, level: number, esc: (t: string) => string): string {
  const title = s.titled ? `<h${level} class="scenetitle">${esc(s.title)}</h${level}>\n` : "";
  if (first) return title;
  if (s.page) return `<hr class="newpage"/>\n${title}`;
  const own = s.separator === undefined ? "" : `<p class="separator">${s.separator ? esc(s.separator) : "&#160;"}</p>\n`;
  return own + (title || own ? title : `<hr class="scene"/>\n`);
}

/** EPUB's word for each of these pages (epub:type, and the ARIA role where there is one), also used in HTML. */
export const matterSemantics: Record<Matter, { type?: string; role?: string }> = {
  copyright: { type: "copyright-page" },
  dedication: { type: "dedication", role: "doc-dedication" },
  epigraph: { type: "epigraph", role: "doc-epigraph" },
  preface: { type: "preface", role: "doc-preface" },
  acknowledgements: { type: "acknowledgments", role: "doc-acknowledgments" },
  about: {},
};

export const matterCss = `hr.newpage { border: 0; height: 0; margin: 2em 0; page-break-after: always; break-after: page; }
p.separator { text-align: center; text-indent: 0; margin: 1.2em 0; }
section.copyright { margin-top: 40%; font-size: 0.9em; }
section.copyright p { text-indent: 0; text-align: left; margin: 0 0 0.5em; }
section.dedication, section.epigraph { margin-top: 25%; }
section.dedication p, section.epigraph p { text-indent: 0; text-align: center; }
.scenetitle { font-weight: bold; text-transform: none; letter-spacing: 0; font-size: 1.05em; margin: 2em 0 1em; }`;
