import { isOrdered } from "../editor/lists";
import { compile, dress, lookOf, openings } from "./compile";
import { keepsTextStyles, type PrintLayout } from "./layout";
import { TAB_CM, bibliography, bibliographyAt, plain, titledMatter, type ExportSource, type Paragraph, type Run } from "./source";
import type { TypeStyle } from "../editor/styles";

/**
 * The book as a LaTeX document of class `book`, to be set with any modern engine (pdfLaTeX, XeLaTeX,
 * LuaLaTeX). Paper, margins and what opens a page come from the print layout; the type is LaTeX's own,
 * as whoever typesets the file will choose it. Pictures come beside it, in `images/`.
 */

const SPECIAL: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  _: "\\_",
  "%": "\\%",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
  "<": "\\textless{}",
  ">": "\\textgreater{}",
  "[": "{[}",
  "]": "{]}",
  '"': "\\textquotedbl{}",
  "\u00a0": "~",
  "\u00ad": "\\-",
  "…": "\\ldots{}",
};
export const tex = (s: string) => s.replace(/[\\{}$&#_%^~<>[\]"\u00a0\u00ad…]/g, (c) => SPECIAL[c]);
/** An address inside \href: only what would end the argument or start a comment. */
const url = (s: string) => encodeURI(decodeSafe(s)).replace(/[%#&{}\\_^~$]/g, (c) => `\\${c}`);
const decodeSafe = (s: string) => {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
};

const BABEL: Record<string, string> = { it: "italian", en: "english", fr: "french", es: "spanish", de: "ngerman", pt: "portuguese", nl: "dutch", sl: "slovene", hr: "croatian" };
const HEADS = ["chapter", "section", "subsection", "subsubsection", "paragraph"];

export interface LatexBook {
  tex: string;
  /** Pictures, by their path beside the file. */
  files: Record<string, Uint8Array>;
}

export function toLatex(source: ExportSource, l: PrintLayout, labels: { contents: string }): LatexBook {
  const src = compile(source, keepsTextStyles(l), l.sceneTitles);
  const { styles } = src;
  const files: Record<string, Uint8Array> = {};
  const names = new Map<string, string>();
  const out: string[] = [];

  const inline = (runs: Run[]): string =>
    runs
      .map((r) => {
        if (r.note !== undefined) return `\\footnote{${tex(r.note)}}`;
        // Spaces stay outside the commands, or they would be lost or underlined.
        const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text)!;
        if (!words) return r.text;
        let t = tex(r.caps === "upper" ? words.toUpperCase() : words);
        if (r.caps === "small") t = `\\textsc{${t}}`;
        if (r.sup) t = `\\textsuperscript{${t}}`;
        if (r.sub) t = `\\textsubscript{${t}}`;
        if (r.italic) t = `\\emph{${t}}`;
        if (r.bold) t = `\\textbf{${t}}`;
        if (r.underline) t = `\\uline{${t}}`;
        if (r.strike) t = `\\sout{${t}}`;
        if (r.highlight) t = `\\highlight{${t}}`;
        if (r.href) t = `\\href{${url(r.href)}}{${t}}`;
        return `${before}${t}${after}`;
      })
      .join("")
      .replace(/\t/g, `\\hspace*{${TAB_CM}cm}`);
  const words = (p: Paragraph, st: TypeStyle[] = styles) => inline(dress(st, p.runs, lookOf(st, p)));

  const picture = (data: string, alt: string) => {
    let name = names.get(data);
    const m = /^data:image\/(png|jpe?g);base64,(.+)$/s.exec(data);
    if (!name && m) {
      name = `images/picture-${names.size + 1}.${m[1] === "png" ? "png" : "jpg"}`;
      names.set(data, name);
      files[name] = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    }
    // LaTeX reads PNG and JPEG: other pictures leave their description.
    return name ? `\\begin{center}\n\\includegraphics[width=\\linewidth,height=0.6\\textheight,keepaspectratio]{${name}}\n\\end{center}` : `\\begin{center}\n\\emph{[${tex(alt)}]}\n\\end{center}`;
  };
  const isList = (p?: Paragraph) => p?.style === "bullet" || p?.style === "ordered";
  const BULLETS: Record<string, string> = { disc: "\\textbullet", circle: "$\\circ$", square: "$\\blacksquare$", diamond: "$\\diamond$", dash: "--", check: "$\\checkmark$" };
  const NUMBERS: Record<string, string> = { "1": "\\arabic", a: "\\alph", A: "\\Alph", i: "\\roman", I: "\\Roman" };

  const mark = (s: string) => (s ? `\\scenebreak[${tex(s)}]` : "\\bigskip");
  const usual = l.sceneBreak ? "\\scenebreak" : "\\bigskip";

  /** `level`: the heading the block sits under, as an index in HEADS. */
  const blocks = (ps: Paragraph[], level: number) => {
    let i = 0;
    const list = (depth: number): string => {
      const { style, marker } = ps[i];
      const env = style === "ordered" ? "enumerate" : "itemize";
      const nth = ["i", "ii", "iii", "iv"][Math.min(depth, 3)];
      const label = !marker ? "" : isOrdered(marker) ? `[label=${NUMBERS[marker[0]] ?? "\\arabic"}*${marker.slice(1)}]` : `[label=${BULLETS[marker] ?? "\\textbullet"}]`;
      const lines = [`\\begin{${env}}${label}`];
      if (style === "ordered" && (ps[i].num ?? 1) !== 1) lines.push(`\\setcounter{enum${nth}}{${ps[i].num! - 1}}`);
      while (i < ps.length && isList(ps[i]) && (ps[i].depth ?? 0) >= depth) {
        const p = ps[i];
        if ((p.depth ?? 0) > depth) {
          lines.push(list(depth + 1));
          continue;
        }
        if (!p.cont && (p.style !== style || p.marker !== marker)) break;
        lines.push(p.cont ? `\n${words(p)}` : `\\item ${words(p)}`);
        i++;
      }
      return [...lines, `\\end{${env}}`].join("\n");
    };
    while (i < ps.length) {
      const p = ps[i];
      if (isList(p)) {
        out.push(list(p.depth ?? 0));
        continue;
      }
      if (p.style === "quote") {
        const quoted: string[] = [];
        while (ps[i]?.style === "quote") quoted.push(words(ps[i++]));
        out.push(`\\begin{quotation}\n${quoted.join("\n\n")}\n\\end{quotation}`);
        continue;
      }
      i++;
      if (p.style === "break") out.push(l.sceneBreak ? usual : mark("* * *"));
      else if (p.picture) out.push(picture(p.picture.src, p.picture.alt));
      else if (p.table) {
        const cols = Math.max(...p.table.rows.map((r) => r.length));
        const rows = p.table.rows.map((r, ri) => `${Array.from({ length: cols }, (_, k) => inline(dress(styles, (r[k] ?? []).map((x) => (p.table!.header && ri === 0 ? { ...x, bold: true } : x))))).join(" & ")} \\\\ \\hline`);
        out.push(`\\begin{center}\n\\begin{tabular}{|${`p{${(0.9 / cols).toFixed(3)}\\linewidth}|`.repeat(cols)}}\n\\hline\n${rows.join("\n")}\n\\end{tabular}\n\\end{center}`);
      } else if (p.style === "h2" || p.style === "h3") out.push(`\\${HEADS[Math.min(4, level + (p.style === "h2" ? 1 : 2))]}*{${inline(p.runs)}}`);
      else if (plain(p) || p.runs.some((r) => r.note !== undefined)) {
        const w = words(p);
        const look = lookOf(styles, p);
        const { align, left, right, firstLine } = look;
        if (look.newPage) out.push("\\clearpage");
        if (align !== "center" && align !== "right" && (left ?? right ?? firstLine) !== undefined) {
          const set = [left !== undefined && `\\leftskip=${left}cm`, right !== undefined && `\\rightskip=${right}cm`, firstLine !== undefined && `\\parindent=${firstLine}cm`].filter(Boolean).join(" ");
          out.push(`{${set} ${w}\\par}`);
          continue;
        }
        out.push(align === "center" || align === "right" ? `\\begin{${align === "center" ? "center" : "flushright"}}\n${w}\n\\end{${align === "center" ? "center" : "flushright"}}` : w);
      }
    }
  };

  const bib = bibliography(src, src.cited ?? []);
  const bibAt = bib.length ? bibliographyAt(src.chapters) : -1;
  const writeBibliography = () => out.push(`\\chapter{${tex(src.noteLabels?.bibliography ?? "Bibliography")}}`, ...bib.map((b) => `\\noindent\\hangindent=2em ${tex(b)}`));

  let stage: "front" | "main" | "back" = "front";
  const enter = (to: typeof stage) => {
    if (stage === to) return;
    stage = to;
    out.push(`\\${to}matter`);
  };
  out.push("\\frontmatter");
  if (l.titlePage) out.push("\\maketitle");
  let contents = !!l.toc;
  // How many chapters a chapter is inside of, for its heading.
  const above: { depth: number; chapter: boolean }[] = [];
  openings(src.chapters, l).forEach(({ chapter: ch, page, part }, ci) => {
    if (ci === bibAt) {
      enter("back");
      writeBibliography();
    }
    const opening = ch.matter && ch.matter !== "acknowledgements" && ch.matter !== "about";
    if (contents && (!ch.matter || titledMatter(ch.matter))) {
      out.push("\\tableofcontents");
      contents = false;
    }
    if (!opening) enter(ch.matter ? "back" : "main");
    if (ch.matter && !titledMatter(ch.matter)) {
      const foot = ch.matter === "copyright";
      out.push(`\\clearpage\n\\thispagestyle{empty}\n\\vspace*{${foot ? "\\fill" : "0.3\\textheight"}}\n\\begin{${foot ? "flushleft" : "center"}}`);
      for (const s of ch.scenes) blocks(s.paragraphs, 0);
      out.push(`\\end{${foot ? "flushleft" : "center"}}\n\\clearpage`);
      return;
    }
    while (above.length && above[above.length - 1].depth >= ch.depth) above.pop();
    const level = Math.min(3, above.filter((a) => a.chapter).length);
    if (ch.title) {
      above.push({ depth: ch.depth, chapter: !part });
      if (ch.separator && !page) out.push(mark(ch.separator));
      const title = `\\${part ? "part" : HEADS[level]}{${tex(ch.title)}}`;
      // \chapter always turns the page: inside this group it does not.
      out.push(page || part || level ? title : `{\\let\\cleardoublepage\\relax\\let\\clearpage\\relax ${title}}`);
    } else if (ci > 0) out.push(page ? "\\clearpage" : ch.separator === undefined ? usual : mark(ch.separator));
    ch.scenes.forEach((s, si) => {
      if (si > 0 && s.page) out.push("\\clearpage");
      else if (si > 0 && (!s.titled || s.separator)) out.push(s.separator === undefined ? usual : mark(s.separator));
      if (s.titled) out.push(`\\${HEADS[Math.min(4, level + 1)]}*{${tex(s.title)}}`);
      blocks(s.paragraphs, s.titled ? level + 1 : level);
    });
  });
  if (bibAt === src.chapters.length) {
    enter("back");
    writeBibliography();
  }
  if (l.end) out.push(`\\begin{center}\n${tex(l.end)}\n\\end{center}`);

  const { page, margins: m } = l;
  const pt = l.size < 10.5 ? 10 : l.size < 11.5 ? 11 : 12;
  const babel = BABEL[src.language.slice(0, 2)] ?? "english";
  const preamble = `% ${src.title.replace(/\s+/g, " ")} (Nonpaper)
\\documentclass[${pt}pt,${l.mirror ? "twoside" : "oneside"},${l.chapter.start === "recto" ? "openright" : "openany"}]{book}
\\usepackage{iftex}
\\ifPDFTeX
  \\usepackage[T1]{fontenc}
  \\usepackage[utf8]{inputenc}
  \\usepackage{textcomp}
\\else
  \\usepackage{fontspec}
  \\providecommand{\\textquotedbl}{\\char"22 }
\\fi
\\usepackage[${babel}]{babel}
\\usepackage[paperwidth=${page.width}mm,paperheight=${page.height}mm,top=${m.top}mm,bottom=${m.bottom}mm,inner=${m.inner}mm,outer=${m.outer}mm]{geometry}
\\usepackage{graphicx}
\\usepackage{amssymb}
\\usepackage{enumitem}
\\usepackage[normalem]{ulem}
\\usepackage[hidelinks]{hyperref}
${l.align === "left" ? "\\raggedright\n" : ""}${l.indent === 0 ? "\\setlength{\\parindent}{0pt}\n\\setlength{\\parskip}{\\baselineskip}" : `\\setlength{\\parindent}{${l.indent}em}`}
% Titles as the writer typed them, without numbers, and in the contents.
\\setcounter{secnumdepth}{-2}
\\setcounter{tocdepth}{1}
\\newcommand{\\scenebreak}[1][${tex(l.sceneBreak || "* * *")}]{\\par\\bigskip{\\centering #1\\par}\\bigskip}
% Words the writer highlighted: change this line to show them.
\\newcommand{\\highlight}[1]{#1}
\\addto\\captions${babel}{\\renewcommand{\\contentsname}{${tex(labels.contents)}}}
\\title{${tex(src.title)}}
\\author{${tex(src.author)}}
\\date{}
`;
  return { tex: `${preamble}\n\\begin{document}\n\n${out.join("\n\n")}\n\n\\end{document}\n`, files };
}
