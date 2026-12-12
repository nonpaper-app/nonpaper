import { htmlToFountain } from "../screenplay/fountain";
import { htmlToMarkdown } from "../project/format";
import { allScenes, bibliography, plain, type ExportSource, type Run } from "./source";

/** Plain-text exports: Final Draft (FDX), Fountain and Markdown. */

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const fdxType = {
  heading: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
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
    if (ps[0]?.el !== "heading") paras.push(`<Paragraph Type="Scene Heading">${fdxText([{ text: scene.title.toUpperCase() }])}</Paragraph>`);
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
    .map((s) => htmlToFountain(docs[s.id] ?? ""))
    .join("\n");
  return `${head}\n\n${body}`;
}

/** The novel as one Markdown file: chapters as headings, scenes split by a centred break. */
export function toMarkdown(src: ExportSource, docs: Record<string, string>): string {
  const out: string[] = [`# ${src.title}`];
  if (src.author) out.push(`*${src.author}*`);
  for (const ch of src.chapters) {
    if (ch.title) out.push(`${"#".repeat(Math.min(6, ch.depth + 2))} ${ch.title}`);
    ch.scenes.forEach((s, i) => {
      if (i > 0) out.push("* * *");
      out.push(htmlToMarkdown(docs[s.id] ?? "").trim());
    });
  }
  // Notes are already ^[text] in the Markdown; the works cited close it.
  const bib = bibliography(src, src.cited ?? []);
  if (bib.length) out.push(`## ${src.noteLabels?.bibliography ?? "Bibliography"}`, ...bib);
  return out.filter(Boolean).join("\n\n") + "\n";
}
