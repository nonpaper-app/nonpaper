import { rgb } from "pdf-lib";
import { grey, ink, loadFonts, newPdf, paperSize, safe, type Paper } from "./pdf";
import { summarize, type AiEvent, type AiRole } from "../ai/log";

/**
 * The authorship statement: a one or two page PDF that sums up the AI log of a project.
 * It states facts the app can vouch for (what the AI proposed, what was accepted) and says plainly what it cannot know.
 */

export interface CertificateLabels {
  heading: string;
  /** «{{title}}», by {{author}} */
  work: string;
  date: string;
  intro: string;
  rule: string;
  numbersTitle: string;
  roles: Record<AiRole, string>;
  /** label for proposals count per role */
  proposals: (n: number) => string;
  corrections: (o: { proposed: number; accepted: number; rejected: number; chars: number }) => string;
  wordsTitle: string;
  words: (n: number) => string;
  modelsTitle: string;
  none: string;
  period: (from: string, to: string) => string;
  limits: string;
  fingerprint: string;
  footer: string;
}

/** SHA-256 of the manuscript's text: proves which version of the book the statement refers to. */
export async function fingerprint(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.normalize("NFC")));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function certificatePdf(
  o: { title: string; author: string; language: string; words: number; text: string; log: AiEvent[]; paper: Paper },
  l: CertificateLabels,
): Promise<Uint8Array> {
  const doc = await newPdf(l.heading, o.author, o.language);
  const fonts = await loadFonts(doc, "garamond");
  const [w, h] = paperSize[o.paper];
  const margin = 72;
  const width = w - margin * 2;
  let page = doc.addPage([w, h]);
  let y = h - margin;
  const s = summarize(o.log);
  const hash = await fingerprint(o.text);

  const words = (text: string, size: number, font = fonts.regular) => {
    const lines: string[] = [];
    for (const para of safe(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) > width && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    return lines;
  };
  const write = (text: string, size = 11.5, opts: { font?: typeof fonts.regular; color?: typeof ink; gap?: number; lead?: number } = {}) => {
    const font = opts.font ?? fonts.regular;
    const lead = opts.lead ?? size * 1.38;
    for (const line of words(text, size, font)) {
      if (y - lead < margin) {
        page = doc.addPage([w, h]);
        y = h - margin;
      }
      y -= lead;
      page.drawText(line, { x: margin, y, size, font, color: opts.color ?? ink });
    }
    y -= opts.gap ?? 8;
  };
  const rule = () => {
    y -= 4;
    page.drawLine({ start: { x: margin, y }, end: { x: w - margin, y }, thickness: 0.5, color: rgb(0.75, 0.75, 0.75) });
    y -= 10;
  };

  write(l.heading, 22, { font: fonts.bold, gap: 6, lead: 26 });
  write(l.work, 14, { font: fonts.italic, gap: 2 });
  write(l.date, 10.5, { color: grey, gap: 14 });
  write(l.intro);
  write(l.rule, 11.5, { gap: 12 });
  rule();

  write(l.numbersTitle, 13, { font: fonts.bold, gap: 4 });
  write(l.words(o.words), 11.5, { gap: 4 });
  if (s.total === 0) write(l.none, 11.5, { gap: 4 });
  else {
    write(l.corrections(s.corrections), 11.5, { gap: 4 });
    for (const role of Object.keys(s.byRole) as AiRole[]) {
      if (role === "proofreader") continue;
      write(`${l.roles[role]}: ${l.proposals(s.byRole[role] ?? 0)}`, 11.5, { gap: 2 });
    }
    if (s.first && s.last) write(l.period(s.first, s.last), 10.5, { color: grey, gap: 10 });
    write(l.modelsTitle, 13, { font: fonts.bold, gap: 4 });
    write(
      Object.entries(s.by)
        .sort((a, b) => b[1] - a[1])
        .map(([by, n]) => `${by} (${n})`)
        .join(", "),
      11.5,
      { gap: 12 },
    );
  }
  rule();
  write(l.limits, 10.5, { color: grey, gap: 10 });
  write(l.fingerprint, 10, { font: fonts.bold, gap: 2 });
  write(hash, 9.5, { color: grey, gap: 14 });
  write(l.footer, 9.5, { font: fonts.italic, color: grey });
  return doc.save();
}
