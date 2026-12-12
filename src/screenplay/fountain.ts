import type { Element } from "./elements";

/**
 * Fountain (https://fountain.io), the open plain-text screenplay format.
 * Converts between it and the editor's HTML (<p data-sp="…">).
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

export function htmlToFountain(html: string): string {
  const out: string[] = [];
  for (const { el, text, dual } of blocksOf(html)) {
    if (!text) continue;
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
        out.push("", text, "");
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

export function fountainToHtml(src: string): string {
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
