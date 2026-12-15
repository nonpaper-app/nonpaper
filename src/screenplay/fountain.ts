import type { Element } from "./elements";
import type { ScriptFormat } from "./formats";

/**
 * Fountain (https://fountain.io), the open plain-text screenplay format.
 * Converts between it and the editor's HTML (<p data-sp="…">).
 * Two formats need rules of their own: a comic's panels are sections ("### description"), and a monologue,
 * which has no names, is plain paragraphs with its directions in brackets.
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function blocksOf(html: string): { el: Element | "p"; text: string; dual: boolean }[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  return [...doc.body.children].map((p) => ({
    el: ((p as HTMLElement).dataset.sp as Element | undefined) ?? "p",
    text: (p.textContent ?? "").replace(/\s+/g, " ").trim(),
    dual: (p as HTMLElement).dataset.dual === "true",
  }));
}

export function htmlToFountain(html: string, format: ScriptFormat = "film"): string {
  const out: string[] = [];
  for (const { el, text, dual } of blocksOf(html)) {
    // An empty panel is still a panel: the page counts it.
    if (el === "panel") {
      out.push("", `### ${text}`.trimEnd(), "");
      continue;
    }
    if (!text) continue;
    if (format === "monologue" && (el === "dialogue" || el === "parenthetical")) {
      const line = el === "parenthetical" ? `(${text.replace(/^\(|\)$/g, "")})` : /^[.>!@#(]/.test(text) ? `\\${text}` : text;
      out.push("", line, "");
      continue;
    }
    if (format === "monologue" && (el === "character" || el === "action")) {
      out.push("", (el === "character" ? "@" : "!") + text, "");
      continue;
    }
    switch (el) {
      case "heading":
        out.push("", /^(INT|EST|EXT|I\/E)/i.test(text) ? text.toUpperCase() : `.${text.toUpperCase()}`, "");
        break;
      case "character":
        // A cue always follows a blank line, otherwise Fountain reads it as more dialogue.
        // «^» after the name: dual dialogue, beside the speech before (https://fountain.io/syntax#dual-dialogue).
        out.push("", text.toUpperCase() + (dual ? " ^" : ""));
        break;
      case "parenthetical":
        out.push(text.startsWith("(") ? text : `(${text})`);
        break;
      case "dialogue":
        out.push(text);
        break;
      case "transition":
        out.push("", /TO:$/.test(text.toUpperCase()) ? text.toUpperCase() : `> ${text.toUpperCase()}`, "");
        break;
      default:
        // Action. A blank line closes any dialogue block before it.
        out.push("", format === "comic" && text.startsWith("#") ? `!${text}` : text, "");
    }
  }
  // Dialogue ends with a blank line before the next action or cue.
  return (
    out
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}

export function fountainToHtml(src: string, format: ScriptFormat = "film"): string {
  const lines = src.replace(/\r/g, "").split("\n");
  const html: string[] = [];
  const p = (el: Element, text: string) => html.push(`<p data-sp="${el}">${esc(text)}</p>`);
  let inDialogue = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const prevBlank = i === 0 || !lines[i - 1].trim();
    const nextLine = lines[i + 1]?.trim() ?? "";
    if (!line) {
      inDialogue = false;
      continue;
    }
    if (format === "monologue") {
      if (/^\.[^.]/.test(line)) p("heading", line.slice(1));
      else if (/^(INT|EST|EXT|I\/E)[. ]/.test(line)) p("heading", line);
      else if (/^\(.*\)$/.test(line)) p("parenthetical", line.slice(1, -1));
      else if (line.startsWith("@")) p("character", line.slice(1));
      else if (line.startsWith("!")) p("action", line.slice(1));
      else if (line.startsWith(">")) p("transition", line.replace(/^>\s*/, ""));
      else p("dialogue", line.replace(/^\\/, ""));
      continue;
    }
    if (format === "comic" && /^###(\s|$)/.test(line)) {
      inDialogue = false;
      p("panel", line.slice(3).trim());
      continue;
    }
    if (inDialogue) {
      if (/^\(.*\)$/.test(line)) p("parenthetical", line.slice(1, -1)); // the editor draws the brackets
      else p("dialogue", line);
      continue;
    }
    if (prevBlank && (/^(INT|EST|EXT|I\/E)[. ]/i.test(line) || /^\.[^.]/.test(line))) {
      p("heading", line.replace(/^\./, ""));
      continue;
    }
    if (prevBlank && (/^>\s*/.test(line) && !line.endsWith("<"))) {
      p("transition", line.replace(/^>\s*/, ""));
      continue;
    }
    if (prevBlank && /^[A-ZÀ-Ý .\-]+TO:$/.test(line)) {
      p("transition", line);
      continue;
    }
    if (prevBlank && nextLine && line === line.toUpperCase() && /\p{L}/u.test(line) && !/^[!]/.test(line)) {
      const dual = /\s*\^$/.test(line);
      const name = line.replace(/^@/, "").replace(/\s*\^$/, "");
      html.push(`<p data-sp="character"${dual ? ' data-dual="true"' : ""}>${esc(name)}</p>`);
      inDialogue = true;
      continue;
    }
    p("action", line.replace(/^!/, ""));
  }
  return html.join("");
}

/** Rough length: about 55 lines a page, one page a minute. */
export function estimatePages(html: string): number {
  let lines = 0;
  for (const { el, text } of blocksOf(html)) {
    if (!text && el !== "action") continue;
    const wrap = (width: number) => Math.max(1, Math.ceil(text.length / width));
    if (el === "heading" || el === "transition") lines += 2;
    else if (el === "character") lines += 1;
    else if (el === "dialogue") lines += wrap(35);
    else if (el === "parenthetical") lines += wrap(25);
    else lines += wrap(60) + 1;
  }
  return lines / 55;
}

/**
 * What Fountain cannot hold: each paragraph's lasting id (for locked pages) and the text written in each
 * revision colour. Saved next to the scene as `<scene>.marks.json`, put back when the scene is read.
 * Paragraphs are matched in order by their text, so a file edited in another program keeps what still matches.
 */
export interface ScriptMarks {
  paragraphs: { pid?: string; text: string; revs?: { text: string; rev: string }[] }[];
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim().replace(/^\(|\)$/g, "").toLowerCase();

export function scriptMarks(html: string): ScriptMarks | null {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const paragraphs: ScriptMarks["paragraphs"] = [];
  let any = false;
  for (const p of doc.body.querySelectorAll<HTMLElement>("p[data-sp]")) {
    const text = (p.textContent ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue; // Fountain keeps no empty paragraphs
    const revs = [...p.querySelectorAll<HTMLElement>("[data-rev]")].map((s) => ({ text: s.textContent ?? "", rev: s.dataset.rev! })).filter((r) => r.text.trim());
    if (p.dataset.pid || revs.length) any = true;
    paragraphs.push({ ...(p.dataset.pid && { pid: p.dataset.pid }), text, ...(revs.length && { revs }) });
  }
  return any ? { paragraphs } : null;
}

export function applyScriptMarks(html: string, marks: ScriptMarks): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const ps = [...doc.body.querySelectorAll<HTMLElement>("p[data-sp]")];
  let k = 0;
  for (const p of ps) {
    const text = norm(p.textContent ?? "");
    // The next stored paragraph with the same text (skipping ones that were deleted elsewhere).
    let j = k;
    while (j < marks.paragraphs.length && norm(marks.paragraphs[j].text) !== text) j++;
    if (j === marks.paragraphs.length) continue;
    const m = marks.paragraphs[j];
    k = j + 1;
    if (m.pid) p.dataset.pid = m.pid;
    for (const r of m.revs ?? []) {
      // Wrap the first unmarked occurrence of the revised text.
      const walker = doc.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
        if (n.parentElement?.dataset.rev) continue;
        const at = n.data.toLowerCase().indexOf(r.text.toLowerCase());
        if (at < 0) continue;
        const piece = n.splitText(at);
        piece.splitText(r.text.length);
        const span = doc.createElement("span");
        span.dataset.rev = r.rev;
        piece.replaceWith(span);
        span.append(piece);
        break;
      }
    }
  }
  return doc.body.innerHTML;
}
