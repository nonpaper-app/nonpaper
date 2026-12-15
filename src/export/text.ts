import { forBook } from "../editor/comments";
import { htmlToFountain } from "../screenplay/fountain";
import { htmlToMarkdown } from "../project/format";
import { placed, replaceInHtml } from "./compile";
import { placeholderValues, resolvePlaceholders, standings } from "./placeholders";
import { allScenes, bibliography, bibliographyAt, plain, type ExportSource, type Run } from "./source";

/** Plain-text exports: Final Draft (FDX), Fountain and Markdown. */

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const fdxType = {
  heading: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
  panel: "Action",
} as const;

const fdxText = (runs: Run[]) =>
  runs
    .map((r) => {
      const style = [r.bold && "Bold", r.italic && "Italic"].filter(Boolean).join("+");
      return `<Text${style ? ` Style="${style}"` : ""}>${xml(r.text)}</Text>`;
    })
    .join("") || "<Text></Text>";

/** Final Draft 8+ document: opens in Final Draft, Fade In, WriterDuet, Highland and Celtx. */
export function toFdx(src: ExportSource, labels: { writtenBy: string }): string {
  const paras: string[] = [];
  for (const scene of allScenes(src)) {
    const ps = scene.paragraphs.filter((p) => plain(p));
    // The text of a folder has no heading of its own.
    if (ps[0]?.el !== "heading" && scene.title) paras.push(`<Paragraph Type="Scene Heading">${fdxText([{ text: scene.title.toUpperCase() }])}</Paragraph>`);
    // Dual dialogue: the speech before and the «dual» one go inside <DualDialogue>, as Final Draft writes it.
    let speechStart = -1;
    let dualOpen = false;
    const closeDual = () => {
      if (dualOpen) paras.push("</DualDialogue></Paragraph>");
      dualOpen = false;
    };
    for (const p of ps) {
      const el = p.el ?? "action";
      if (el === "character") {
        if (p.dual && speechStart >= 0 && !dualOpen) {
          paras.splice(speechStart, 0, "<Paragraph><DualDialogue>");
          dualOpen = true;
        } else closeDual();
        speechStart = paras.length;
      } else if (el !== "dialogue" && el !== "parenthetical") {
        closeDual();
        speechStart = -1;
      }
      const runs = el === "parenthetical" ? [{ text: `(${plain(p).replace(/^\(|\)$/g, "")})` }] : p.runs;
      paras.push(`<Paragraph Type="${fdxType[el]}">${fdxText(runs)}</Paragraph>`);
    }
    closeDual();
  }
  const tp = (s: string) => `<Paragraph Alignment="Center" Type="Action"><Text>${xml(s)}</Text></Paragraph>`;
  const title = [tp(src.title.toUpperCase()), tp(""), tp(src.author ? labels.writtenBy : ""), tp(""), tp(src.author)].join("\n      ");
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
    ${paras.join("\n    ")}
  </Content>
  <TitlePage>
    <Content>
      ${title}
    </Content>
  </TitlePage>
</FinalDraft>
`;
}

/** Fountain with a title page (https://fountain.io/syntax#title-page). */
export function toFountain(src: ExportSource, docs: Record<string, string>, labels: { writtenBy: string }): string {
  const head = [`Title: ${src.title}`, ...(src.author ? [`Credit: ${labels.writtenBy}`, `Author: ${src.author}`] : [])].join("\n");
  const body = allScenes(src)
    .map((s) => htmlToFountain(docs[s.id] ?? "", src.scriptFormat))
    .join("\n");
  return `${head}\n\n${body}`;
}

/** A mark as plain words: nothing in it is read as Markdown. */
const literal = (s: string) => s.replace(/[\\`*_{}[\]#+\-.!>~]/g, "\\$&");

/**
 * The novel as one Markdown file: chapters as headings, scenes split by a centred break. MultiMarkdown has
 * the title and author in its metadata (so chapters start at the first heading) and numbered notes.
 */
export function toMarkdown(source: ExportSource, docs: Record<string, string>, flavour: "markdown" | "multimarkdown" = "markdown", sceneTitles = false): string {
  const mmd = flavour === "multimarkdown";
  const at = standings(source.chapters);
  const valuesOf = new Map(source.chapters.flatMap((c, i) => c.scenes.map((s) => [s.id, source.asTyped ? undefined : placeholderValues(source, at[i])] as const)));
  const src = placed(source.asTyped ? source : resolvePlaceholders(source), sceneTitles);
  const out: string[] = [];
  const notes: string[] = [];
  if (mmd) {
    const line = (k: string, v: string) => (v ? `${k}: ${v.replace(/\s+/g, " ").trim()}\n` : "");
    out.push(`${line("Title", src.title)}${line("Author", src.author)}${line("Language", src.language)}`.trim());
  } else {
    out.push(`# ${src.title}`);
    if (src.author) out.push(`*${src.author}*`);
  }
  /** A scene as Markdown; in MultiMarkdown its notes become [^1], with their text at the end. */
  const body = (id: string) => {
    let html = replaceInHtml(forBook(docs[id] ?? ""), src.replacements, valuesOf.get(id));
    if (!mmd || !html.includes("data-note")) return htmlToMarkdown(html).trim();
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
    for (const s of doc.body.querySelectorAll("sup[data-note]")) {
      notes.push(`[^${notes.length + 1}]: ${(s.getAttribute("data-note") ?? "").replace(/\s+/g, " ")}`);
      s.replaceWith(`\uE000${notes.length}\uE001`);
    }
    html = doc.body.innerHTML;
    return htmlToMarkdown(html).trim().replace(/\uE000(\d+)\uE001/g, "[^$1]");
  };
  const top = mmd ? 1 : 2;
  const bib = bibliography(src, src.cited ?? []);
  const bibAt = bibliographyAt(src.chapters);
  // Notes are already ^[text] in the Markdown; the works cited close the book, before the acknowledgements.
  const writeBibliography = () => {
    if (bib.length) out.push(`${"#".repeat(top)} ${src.noteLabels?.bibliography ?? "Bibliography"}`, ...bib);
  };
  const mark = (s?: string) => (s === undefined ? "* * *" : s ? literal(s) : "&nbsp;");
  src.chapters.forEach((ch, ci) => {
    if (ci === bibAt) writeBibliography();
    // A page with no title (a dedication) is set off by a rule.
    if (!ch.title && ci > 0 && (ch.matter || src.chapters[ci - 1].matter)) out.push("---");
    else if (ci > 0 && (ch.separator !== undefined || ch.hidden)) out.push(mark(ch.separator));
    if (ch.title) out.push(`${"#".repeat(Math.min(6, ch.depth + top))} ${ch.title}`);
    ch.scenes.forEach((s, i) => {
      if (i > 0 && (!s.titled || s.separator !== undefined)) out.push(mark(s.separator));
      if (s.titled) out.push(`${"#".repeat(Math.min(6, ch.depth + top + 1))} ${s.title}`);
      out.push(body(s.id));
    });
  });
  if (bibAt === src.chapters.length) writeBibliography();
  return [...out, notes.join("\n\n")].filter(Boolean).join("\n\n") + "\n";
}
