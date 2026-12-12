import { strToU8, zipSync, type Zippable } from "fflate";
import { plain, withEndnotes, type Chapter, type ExportSource, type Run } from "./source";
import { fontFiles } from "./pdf";
import { fontNames, type EpubLayout } from "./layout";

/**
 * EPUB 3.3 (https://www.w3.org/TR/epub-33/) with EPUB Accessibility 1.1 metadata, as the
 * European Accessibility Act requires for ebooks sold in the EU since June 2025.
 * Semantic structure: one section per chapter, real headings, <hr> for scene breaks,
 * navigation document with table of contents and landmarks, an NCX for older readers.
 * The writer chooses the look (EpubLayout); text size stays with the reader, as accessibility asks.
 */

export interface EpubLabels {
  contents: string;
  start: string;
  landmarks: string;
  titlePage: string;
  summary: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const inline = (runs: Run[]) =>
  runs
    .map((r) => {
      let t = esc(r.text);
      if (r.sup) return r.ref ? `<sup><a epub:type="noteref" role="doc-noteref" id="to-${r.ref}" href="#${r.ref}">${t}</a></sup>` : `<sup>${t}</sup>`;
      if (r.italic) t = `<em>${t}</em>`;
      if (r.bold) t = `<strong>${t}</strong>`;
      return t;
    })
    .join("");

const xhtml = (lang: string, title: string, body: string, type = "") => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}">
<head>
<meta charset="UTF-8"/>
<title>${esc(title)}</title>
<link rel="stylesheet" type="text/css" href="../css/book.css"/>
</head>
<body${type ? ` epub:type="${type}"` : ""}>
${body}
</body>
</html>
`;

/** The stylesheet from the writer's choices. Sizes are relative: readers can still enlarge the text. */
function cssFor(l: EpubLayout): string {
  const family = l.font === "reader" ? "" : `font-family: "${fontNames[l.font]}", serif;`;
  const font = l.font;
  const faces =
    font === "reader"
      ? ""
      : (["normal 400", "italic 400", "normal 700", "italic 700"] as const)
          .map((v, i) => {
            const [style, weight] = v.split(" ");
            return `@font-face { font-family: "${fontNames[font]}"; font-style: ${style}; font-weight: ${weight}; src: url("../fonts/${font}-${i}.woff") format("woff"); }`;
          })
          .join("\n");
  const hy = l.hyphenate ? "hyphens: auto; -webkit-hyphens: auto; -epub-hyphens: auto;" : "hyphens: manual; -webkit-hyphens: manual;";
  const para =
    l.paragraphs === "indent" ? "margin: 0; text-indent: 1.2em;" : "margin: 0 0 0.9em; text-indent: 0;";
  const flush = l.flushFirst || l.paragraphs === "spaced";
  return `${faces}
body { margin: 0 5%; line-height: ${l.lineHeight}; ${family} ${hy} }
h1, h2, h3, h4, h5, h6 { text-align: ${l.chapter.align}; font-weight: normal; margin: 3em 0 1.5em; line-height: 1.25; page-break-after: avoid; break-after: avoid;${l.chapter.uppercase ? " text-transform: uppercase; letter-spacing: 0.06em;" : ""} }
h1 { font-size: ${(l.chapter.scale * 1.15).toFixed(2)}em; }
h2 { font-size: ${l.chapter.scale.toFixed(2)}em; }
h3, h4, h5, h6 { font-size: ${Math.max(1, l.chapter.scale * 0.8).toFixed(2)}em; }
p { ${para} text-align: ${l.align}; orphans: 2; widows: 2; }
${flush ? "h1 + p, h2 + p, h3 + p, h4 + p, h5 + p, h6 + p, hr + p { text-indent: 0; }" : ""}
${l.dropCap ? 'section[role="doc-chapter"] > h1 + p::first-letter, section[role="doc-chapter"] > h2 + p::first-letter, section[role="doc-chapter"] > h3 + p::first-letter { float: left; font-size: 3.1em; line-height: 0.85; margin: 0.06em 0.08em 0 0; }' : ""}
hr.scene { border: 0; margin: 1.2em 0; text-align: center; height: 1.5em; }
${l.sceneBreak ? `hr.scene::after { content: "${l.sceneBreak}"; }` : ""}
.titlepage { text-align: center; margin-top: 30%; }
.titlepage h1 { margin: 0 0 1em; font-size: 2em; text-transform: none; }
.titlepage p { text-indent: 0; text-align: center; }
p.note { text-indent: 0; font-size: 0.9em; margin: 0 0 0.5em; }
sup { line-height: 0; font-size: 0.7em; }
sup a, p.note a { text-decoration: none; }
nav ol { list-style: none; padding-left: 1em; }
`;
}

/** `cover`: the front cover as a JPEG (Copertina in the Book view); without it the book opens on the title page. */
export async function toEpub(source: ExportSource, layout: EpubLayout, labels: EpubLabels & { cover?: string }, cover?: Uint8Array): Promise<Uint8Array> {
  const src = withEndnotes(source);
  const lang = src.language;
  const id = `urn:uuid:${crypto.randomUUID()}`;
  const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");

  // Untitled blocks join the chapter before them; a book that starts untitled gets a "Start" chapter.
  const chapters: Chapter[] = [];
  for (const ch of src.chapters) {
    const prev = chapters[chapters.length - 1];
    if (!ch.title && prev) prev.scenes.push(...ch.scenes); // a scene break separates them
    else chapters.push({ ...ch, title: ch.title || labels.start, scenes: [...ch.scenes] });
  }

  const files: Zippable = {};
  const items: { id: string; href: string; type: string; props?: string }[] = [];
  const spine: string[] = [];
  const add = (fid: string, href: string, data: string, type = "application/xhtml+xml", props?: string, inSpine = true) => {
    files[`OEBPS/${href}`] = strToU8(data);
    items.push({ id: fid, href, type, props });
    if (inSpine) spine.push(fid);
  };

  add("css", "css/book.css", cssFor(layout), "text/css", undefined, false);
  // The chosen font travels with the book (all four are SIL Open Font License).
  if (layout.font !== "reader") {
    const urls = fontFiles[layout.font];
    for (const [i, url] of urls.entries()) {
      const href = `fonts/${layout.font}-${i}.woff`;
      files[`OEBPS/${href}`] = new Uint8Array(await (await fetch(url)).arrayBuffer());
      items.push({ id: `font${i}`, href, type: "font/woff" });
    }
  }
  if (cover) {
    files["OEBPS/images/cover.jpg"] = cover;
    items.push({ id: "cover-image", href: "images/cover.jpg", type: "image/jpeg", props: "cover-image" });
    add(
      "cover",
      "text/cover.xhtml",
      xhtml(lang, labels.cover ?? src.title, `<section epub:type="cover" class="cover"><img src="../images/cover.jpg" alt="${esc(labels.cover ?? src.title)}" style="display:block;max-width:100%;max-height:100vh;margin:0 auto"/></section>`),
    );
  }
  add(
    "titlepage",
    "text/title.xhtml",
    xhtml(
      lang,
      src.title,
      `<section class="titlepage" epub:type="titlepage" aria-label="${esc(labels.titlePage)}">
<h1>${esc(src.title)}</h1>
${src.author ? `<p>${esc(src.author)}</p>` : ""}
</section>`,
      "frontmatter",
    ),
  );

  const toc: { depth: number; title: string; href: string }[] = [];
  chapters.forEach((ch, i) => {
    const href = `text/ch-${String(i + 1).padStart(3, "0")}.xhtml`;
    const h = Math.min(6, ch.depth + 1);
    const body = ch.scenes
      .map((s, si) => {
        const paras = s.paragraphs
          .filter((p) => plain(p))
          .map((p) =>
            // A note: its number leads back to the place in the text.
            p.anchor ? `<p class="note" id="${p.anchor}"><a role="doc-backlink" href="#to-${p.anchor}">${inline(p.runs.slice(0, 1))}</a>${inline(p.runs.slice(1))}</p>` : `<p>${inline(p.runs)}</p>`,
          );
        return `${si > 0 ? `<hr class="scene"/>\n` : ""}${paras.join("\n")}`;
      })
      .join("\n");
    add(
      `ch${i + 1}`,
      href,
      // A folder with no text of its own that holds other folders is a part ("Parte prima").
      xhtml(lang, ch.title, `<section epub:type="${ch.scenes.length ? "chapter" : "part"}" role="${ch.scenes.length ? "doc-chapter" : "doc-part"}" aria-labelledby="h${i + 1}">\n<h${h} id="h${i + 1}">${esc(ch.title)}</h${h}>\n${body}\n</section>`, "bodymatter"),
    );
    toc.push({ depth: ch.depth, title: ch.title, href });
  });

  // Table of contents nested by depth.
  const navList = (() => {
    let out = "<ol>";
    let depth = 0;
    toc.forEach((e, i) => {
      const d = Math.min(e.depth, depth + 1);
      if (i > 0) {
        if (d > depth) out += "<ol>";
        else {
          out += "</li>";
          for (let k = depth; k > d; k--) out += "</ol></li>";
        }
      }
      out += `<li><a href="${e.href}">${esc(e.title)}</a>`;
      depth = d;
    });
    out += "</li>";
    for (let k = depth; k > 0; k--) out += "</ol></li>";
    return out + "</ol>";
  })();
  const firstChapter = toc[0]?.href ?? "text/title.xhtml";
  add(
    "nav",
    "nav.xhtml",
    xhtml(
      lang,
      labels.contents,
      `<nav epub:type="toc" role="doc-toc" id="toc">
<h1 id="toc-title">${esc(labels.contents)}</h1>
${navList}
</nav>
<nav epub:type="landmarks" id="landmarks" hidden="hidden">
<h2>${esc(labels.landmarks)}</h2>
<ol>
${cover ? `<li><a epub:type="cover" href="text/cover.xhtml">${esc(labels.cover ?? src.title)}</a></li>\n` : ""}<li><a epub:type="titlepage" href="text/title.xhtml">${esc(labels.titlePage)}</a></li>
<li><a epub:type="toc" href="nav.xhtml">${esc(labels.contents)}</a></li>
<li><a epub:type="bodymatter" href="${firstChapter}">${esc(labels.start)}</a></li>
</ol>
</nav>`,
    ).replace('href="../css/book.css"', 'href="css/book.css"'),
    "application/xhtml+xml",
    "nav",
  );

  // NCX: not required by EPUB 3, still read by some older devices.
  const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${lang}">
<head><meta name="dtb:uid" content="${id}"/></head>
<docTitle><text>${esc(src.title)}</text></docTitle>
<navMap>
${toc.map((e, i) => `<navPoint id="np${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(e.title)}</text></navLabel><content src="${e.href}"/></navPoint>`).join("\n")}
</navMap>
</ncx>
`;
  add("ncx", "toc.ncx", ncx, "application/x-dtbncx+xml", undefined, false);

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${id}</dc:identifier>
<dc:title>${esc(src.title)}</dc:title>
${src.author ? `<dc:creator id="creator">${esc(src.author)}</dc:creator>\n<meta refines="#creator" property="role" scheme="marc:relators">aut</meta>` : ""}
<dc:language>${lang}</dc:language>
<meta property="dcterms:modified">${modified}</meta>
<meta property="schema:accessMode">textual</meta>${cover ? '\n<meta property="schema:accessMode">visual</meta>\n<meta property="schema:accessibilityFeature">alternativeText</meta>' : ""}
<meta property="schema:accessModeSufficient">textual</meta>
<meta property="schema:accessibilityFeature">structuralNavigation</meta>
<meta property="schema:accessibilityFeature">tableOfContents</meta>
<meta property="schema:accessibilityFeature">readingOrder</meta>
<meta property="schema:accessibilityFeature">displayTransformability</meta>
<meta property="schema:accessibilityHazard">none</meta>
<meta property="schema:accessibilitySummary">${esc(labels.summary)}</meta>
<meta name="generator" content="Nonpaper"/>${cover ? '\n<meta name="cover" content="cover-image"/>' : ""}
</metadata>
<manifest>
${items.map((it) => `<item id="${it.id}" href="${it.href}" media-type="${it.type}"${it.props ? ` properties="${it.props}"` : ""}/>`).join("\n")}
</manifest>
<spine toc="ncx">
${spine.map((s) => `<itemref idref="${s}"${s === "nav" ? ' linear="no"' : ""}/>`).join("\n")}
</spine>
</package>
`;
  files["OEBPS/content.opf"] = strToU8(opf);
  files["META-INF/container.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`);

  // The mimetype must be the first entry, stored without compression.
  return zipSync({ mimetype: [strToU8("application/epub+zip"), { level: 0 }], ...files }, { level: 9 });
}
