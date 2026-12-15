import { isOrdered } from "../editor/lists";
import { fontNames, type EpubLayout } from "./layout";
import { compile, matterCss, matterSemantics, sceneLead, screenChapters, paragraphAttrs, screenCss, screenTabs, typedSpan } from "./compile";
import type { TypeStyle } from "../editor/styles";
import { plain, withEndnotes, type ExportSource, type Paragraph, type Run } from "./source";

/**
 * The book as one self-contained HTML file: UTF-8, the book's language, a small stylesheet inline,
 * pictures as data: URLs, a table of contents at the top, notes at the end of each chapter with
 * links back to the text. The look follows the ebook settings (EpubLayout), as the two are read on screen.
 */

export interface HtmlLabels {
  /** Heading of the table of contents. */
  contents: string;
  /** Title of the opening block when the book starts with text outside any chapter. */
  start: string;
  /** Alternative text of the cover picture. */
  cover?: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const inlineWith = (styles: TypeStyle[], runs: Run[]) =>
  runs
    .map((r) => {
      let t = screenTabs(esc(r.text));
      if (r.sup && (r.ref || !r.cstyle)) return r.ref ? `<sup><a class="noteref" role="doc-noteref" id="to-${r.ref}" href="#${r.ref}">${t}</a></sup>` : `<sup>${t}</sup>`;
      if (r.italic) t = `<em>${t}</em>`;
      if (r.bold) t = `<strong>${t}</strong>`;
      if (r.underline) t = `<u>${t}</u>`;
      if (r.strike) t = `<s>${t}</s>`;
      if (r.highlight) t = `<mark>${t}</mark>`;
      if (r.sub) t = `<sub>${t}</sub>`;
      t = typedSpan(styles, r, t);
      if (r.href) t = `<a href="${esc(r.href)}">${t}</a>`;
      return t;
    })
    .join("");

const isList = (p: Paragraph) => p.style === "bullet" || p.style === "ordered";

/** The list's marker as HTML: the type for letters and Roman numerals, a list-style for the rest. */
function markerAttrs(m: Paragraph["marker"]) {
  if (!m) return "";
  if (isOrdered(m)) {
    const style = m === "1)" ? "np-decimal-paren" : m === "a)" ? "np-lower-alpha-paren" : "";
    return `${m[0] === "1" ? "" : ` type="${m[0]}"`}${style ? ` class="${style}"` : ""}`;
  }
  const css = { circle: "circle", square: "square", diamond: "'◊  '", dash: "'–  '", check: "'✓  '", disc: "disc" }[m];
  return ` style="list-style-type: ${css}"`;
}

/** A scene's paragraphs as HTML, as in the EPUB: headings below the chapter's, quotations, nested lists, breaks, pictures, tables. */
function blocksHtml(ps: Paragraph[], chapterLevel: number, styles: TypeStyle[]): string {
  const inline = (runs: Run[]) => inlineWith(styles, runs);
  const attrs = (p: Paragraph) => paragraphAttrs(styles, p);
  const out: string[] = [];
  let i = 0;
  const list = (depth: number): string => {
    const tag = ps[i].style === "ordered" ? "ol" : "ul";
    const start = tag === "ol" && ps[i].num && ps[i].num !== 1 ? ` start="${ps[i].num}"` : "";
    let html = `<${tag}${start}${markerAttrs(ps[i].marker)}>`;
    let open = false;
    const style = ps[i].style;
    const marker = ps[i].marker;
    while (i < ps.length && isList(ps[i]) && (ps[i].depth ?? 0) >= depth) {
      const p = ps[i];
      if ((p.depth ?? 0) > depth) {
        html += list(depth + 1);
        continue;
      }
      if ((p.style !== style || p.marker !== marker) && !p.cont) break; // another kind of list starts here
      if (open && p.cont) html += `<p>${inline(p.runs)}</p>`;
      else {
        if (open) html += "</li>";
        html += `<li><p${attrs(p)}>${inline(p.runs)}</p>`;
        open = true;
      }
      i++;
    }
    return html + (open ? "</li>" : "") + `</${tag}>`;
  };
  while (i < ps.length) {
    const p = ps[i];
    if (isList(p)) {
      out.push(list(p.depth ?? 0));
      continue;
    }
    if (p.style === "quote") {
      const quoted: string[] = [];
      while (i < ps.length && ps[i].style === "quote") quoted.push(`<p${attrs(ps[i])}>${inline(ps[i++].runs)}</p>`);
      out.push(`<blockquote>${quoted.join("")}</blockquote>`);
      continue;
    }
    i++;
    if (p.style === "break") out.push(`<hr class="scene">`);
    else if (p.picture) out.push(`<figure class="picture"><img src="${esc(p.picture.src)}" alt="${esc(p.picture.alt)}"></figure>`);
    else if (p.table) {
      const [head, ...body] = p.table.header ? p.table.rows : [undefined, ...p.table.rows];
      const row = (cells: Run[][], tag: string) => `<tr>${cells.map((c) => `<${tag}>${inline(c)}</${tag}>`).join("")}</tr>`;
      out.push(`<table>${head ? `<thead>${row(head, "th")}</thead>` : ""}<tbody>${body.map((r) => row(r!, "td")).join("")}</tbody></table>`);
    } else if (p.style === "h2" || p.style === "h3") {
      const h = Math.min(6, chapterLevel + (p.style === "h2" ? 1 : 2));
      out.push(`<h${h}${paragraphAttrs(styles, p, ["inner"])}>${inline(p.runs)}</h${h}>`);
    } else if (p.anchor)
      // A note: its number leads back to the place in the text.
      out.push(`<p class="note" id="${p.anchor}" role="doc-endnote"><a role="doc-backlink" href="#to-${p.anchor}">${inline(p.runs.slice(0, 1))}</a>${inline(p.runs.slice(1))}</p>`);
    else if (plain(p) || p.runs.length) out.push(`<p${attrs(p)}>${inline(p.runs)}</p>`);
  }
  return out.join("\n");
}

/** The stylesheet from the ebook settings; the chosen font is named, with a book face to fall back on. */
function cssFor(l: EpubLayout, styles: TypeStyle[]): string {
  const family = l.font === "reader" ? `Georgia, "Times New Roman", serif` : `"${fontNames[l.font]}", Georgia, serif`;
  const hy = l.hyphenate ? "hyphens: auto; -webkit-hyphens: auto;" : "hyphens: manual;";
  const para = l.paragraphs === "indent" ? "margin: 0; text-indent: 1.2em;" : "margin: 0 0 0.9em; text-indent: 0;";
  const flush = l.flushFirst || l.paragraphs === "spaced";
  return `
html { background: #fdfcf9; color: #1d1b18; }
body { max-width: 36em; margin: 0 auto; padding: 3em 1.5em 6em; font-family: ${family}; font-size: 1.125rem; line-height: ${l.lineHeight}; ${hy} }
h1, h2, h3, h4, h5, h6 { font-weight: normal; line-height: 1.25; break-after: avoid; }
header.titlepage { text-align: center; margin: 4em 0 5em; }
header.titlepage h1 { font-size: 2.2em; margin: 0 0 0.6em; }
header.titlepage p { text-indent: 0; text-align: center; font-size: 1.1em; }
nav.toc { margin: 0 0 4em; }
nav.toc h2 { font-size: 1.2em; text-align: center; }
nav.toc ol { list-style: none; padding-left: 1.2em; margin: 0; }
nav.toc > ol { padding-left: 0; }
nav.toc a { color: inherit; text-decoration: none; }
nav.toc a:hover { text-decoration: underline; }
section.chapter { margin-top: 5em; }
h2.chapter, h3.chapter, h4.chapter, h5.chapter, h6.chapter { text-align: ${l.chapter.align}; font-size: ${l.chapter.scale.toFixed(2)}em; margin: 0 0 1.5em;${l.chapter.uppercase ? " text-transform: uppercase; letter-spacing: 0.06em;" : ""} }
p { ${para} text-align: ${l.align}; orphans: 2; widows: 2; }
${flush ? "h1 + p, h2 + p, h3 + p, h4 + p, h5 + p, h6 + p, hr + p, p.separator + p, blockquote + p, ul + p, ol + p, table + p, figure + p { text-indent: 0; }" : ""}
hr.scene { border: 0; margin: 1.2em 0; text-align: center; height: 1.5em; }
${l.sceneBreak ? `hr.scene::after { content: "${l.sceneBreak.replace(/["\\]/g, "\\$&")}"; }` : ""}
.inner { text-align: left; font-weight: bold; font-size: 1.05em; margin: 1.5em 0 0.5em; }
blockquote { margin: 1em 1.5em; font-size: 0.95em; }
blockquote p, li p, td p, th p, p.note { text-indent: 0; }
ul, ol { margin: 0.8em 0; padding-left: 1.5em; }
@counter-style np-decimal-paren { system: extends decimal; suffix: ") "; }
@counter-style np-lower-alpha-paren { system: extends lower-alpha; suffix: ") "; }
ol.np-decimal-paren { list-style-type: np-decimal-paren; }
ol.np-lower-alpha-paren { list-style-type: np-lower-alpha-paren; }
figure { margin: 1.2em 0; text-align: center; }
figure img { max-width: 100%; height: auto; }
table { border-collapse: collapse; width: 100%; margin: 1em 0; font-size: 0.9em; }
th, td { border: 1px solid #999; padding: 0.25em 0.5em; vertical-align: top; text-align: left; }
mark { background: #f4e27a; color: inherit; }
sup { line-height: 0; font-size: 0.7em; }
sup a, p.note a { text-decoration: none; }
p.note { font-size: 0.9em; margin: 0 0 0.5em; }
section.notes { margin-top: 2em; border-top: 1px solid #ccc; padding-top: 1em; }
section.notes h3, section.notes h4, section.notes h5, section.notes h6 { font-size: 1em; font-weight: bold; }
figure.cover { margin: 0 0 4em; }
figure.cover img { max-height: 90vh; }
@media print { html { background: none; } body { max-width: none; padding: 0; } section.chapter, section.matter { break-before: page; margin-top: 0; } }
${matterCss}
section.matter { margin-top: 5em; }
${screenCss(styles)}
`;
}

function base64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** `cover`: the front cover as a JPEG, shown before the title. */
export function toHtml(source: ExportSource, layout: EpubLayout, labels: HtmlLabels, cover?: Uint8Array): string {
  const ready = compile(source, layout.textStyles ?? true, layout.sceneTitles);
  const { styles } = ready;
  const src = withEndnotes(ready);
  const lang = esc(src.language);

  // Untitled blocks join the chapter before them, as in the EPUB; a book that starts untitled gets a "Start" chapter.
  const chapters = screenChapters(src.chapters, labels.start);

  // The book title is the only <h1>: chapters start at <h2>.
  const sections = chapters.map((ch, i) => {
    const h = Math.min(6, ch.depth + 2);
    const scenes: string[] = [];
    let notes = "";
    ch.scenes.forEach((s, si) => {
      if (s.id.startsWith("notes-")) {
        const hn = Math.min(6, h + 1);
        notes = `<section class="notes" role="doc-endnotes" aria-label="${esc(s.title)}">\n<h${hn}>${esc(s.title)}</h${hn}>\n${blocksHtml(s.paragraphs.slice(1), h, styles)}\n</section>`;
        return;
      }
      const n = Math.min(6, h + 1);
      scenes.push(`${sceneLead(s, si === 0, n, esc)}${blocksHtml(s.paragraphs, s.titled ? n : h, styles)}`);
    });
    if (ch.matter) {
      const { role } = matterSemantics[ch.matter];
      const name = ch.title ? `aria-labelledby="h-${i + 1}"` : `aria-label="${esc(ch.scenes[0]?.title || src.title)}"`;
      return `<section class="matter ${ch.matter}" id="ch-${i + 1}"${role ? ` role="${role}"` : ""} ${name}>\n${ch.title ? `<h${h} class="chapter" id="h-${i + 1}">${esc(ch.title)}</h${h}>\n` : ""}${scenes.join("\n")}${notes ? `\n${notes}` : ""}\n</section>`;
    }
    const role = ch.scenes.length && ch.level !== "part" ? "doc-chapter" : "doc-part";
    return `<section class="chapter" id="ch-${i + 1}" role="${role}" aria-labelledby="h-${i + 1}">\n<h${h} class="chapter" id="h-${i + 1}">${esc(ch.title)}</h${h}>\n${scenes.join("\n")}${notes ? `\n${notes}` : ""}\n</section>`;
  });

  // Table of contents nested by depth.
  const toc = (() => {
    let out = "<ol>";
    let depth = 0;
    const listed = chapters.map((ch, i) => ({ ch, id: i + 1 })).filter(({ ch }) => ch.title);
    listed.forEach(({ ch, id }, i) => {
      const d = Math.min(ch.depth, depth + 1);
      if (i > 0) {
        if (d > depth) out += "<ol>";
        else {
          out += "</li>";
          for (let k = depth; k > d; k--) out += "</ol></li>";
        }
      }
      out += `<li><a href="#ch-${id}">${esc(ch.title)}</a>`;
      depth = d;
    });
    if (listed.length) out += "</li>";
    for (let k = depth; k > 0; k--) out += "</ol></li>";
    return out + "</ol>";
  })();

  const coverHtml = cover ? `<figure class="cover"><img src="data:image/jpeg;base64,${base64(cover)}" alt="${esc(labels.cover ?? src.title)}"></figure>\n` : "";
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(src.title)}</title>
${src.author ? `<meta name="author" content="${esc(src.author)}">\n` : ""}<meta name="generator" content="Nonpaper">
<style>${cssFor(layout, styles)}</style>
</head>
<body>
${coverHtml}<header class="titlepage">
<h1>${esc(src.title)}</h1>
${src.author ? `<p class="author">${esc(src.author)}</p>\n` : ""}</header>
${chapters.some((c) => c.title) ? `<nav class="toc" role="doc-toc" aria-labelledby="toc-title">\n<h2 id="toc-title">${esc(labels.contents)}</h2>\n${toc}\n</nav>\n` : ""}<main>
${sections.join("\n")}
</main>
</body>
</html>
`;
}
