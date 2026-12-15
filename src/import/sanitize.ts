/**
 * HTML from outside (files, web pages) cut down to what a note can hold. Only the tags and attributes
 * listed here get through: scripts, styles, forms, handlers and frames never reach the project.
 */

const KEEP: Record<string, string> = {
  P: "p", H1: "h1", H2: "h2", H3: "h3", H4: "h3", H5: "h3", H6: "h3", BLOCKQUOTE: "blockquote", UL: "ul", OL: "ol", LI: "li",
  STRONG: "strong", B: "strong", EM: "em", I: "em", CITE: "em", U: "u", S: "s", DEL: "s", STRIKE: "s", MARK: "mark",
  SUP: "sup", SUB: "sub", BR: "br", HR: "hr", A: "a", IMG: "img", TABLE: "table", THEAD: "thead", TBODY: "tbody", TR: "tr", TD: "td", TH: "th",
};
/** Gone with all they hold. */
const DROP = new Set([
  "SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "CANVAS", "AUDIO", "VIDEO", "FORM", "INPUT",
  "BUTTON", "SELECT", "TEXTAREA", "LINK", "META", "BASE", "TITLE", "HEAD",
]);
const BLOCK = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "UL", "OL", "LI", "HR", "TABLE", "THEAD", "TBODY", "TR", "TD", "TH"]);
/** Unwrapped, but their content is a paragraph of its own. */
const BOX = new Set(["DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE", "NAV", "FIGURE", "FIGCAPTION", "PRE", "ADDRESS", "DL", "DT", "DD", "CENTER", "BODY"]);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A web or mail address, or undefined: never `javascript:`, `data:` or `file:`. */
export function safeLink(href: string, base?: string): string | undefined {
  try {
    const u = new URL(href.trim(), base);
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** `base`: the page's address, for its relative links. */
export function sanitizeHtml(html: string, base?: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.body ? cleanElement(doc.body, base) : "";
}

export function cleanElement(root: Element, base?: string): string {
  /** The inside of an element, with loose text between blocks gathered into paragraphs when `wrap`. */
  const inside = (el: Element, wrap: boolean): string => {
    let out = "";
    let line = "";
    const flush = () => {
      if (line.replace(/<br>/g, "").trim()) out += wrap ? `<p>${line.trim()}</p>` : line;
      else if (!wrap) out += line;
      line = "";
    };
    for (const c of Array.from(el.childNodes)) {
      if (c.nodeType === 3) {
        line += esc((c.textContent ?? "").replace(/\s+/g, " "));
        continue;
      }
      if (c.nodeType !== 1) continue;
      const e = c as Element;
      const tag = e.tagName.toUpperCase();
      if (DROP.has(tag)) continue;
      if (BLOCK.has(tag) || BOX.has(tag)) {
        flush();
        out += block(e, tag, wrap);
      } else line += inline(e, tag);
    }
    flush();
    return out;
  };
  const block = (e: Element, tag: string, wrap: boolean): string => {
    if (BOX.has(tag)) return inside(e, wrap);
    if (tag === "HR") return "<hr>";
    const name = KEEP[tag];
    // Lists, quotations and cells hold paragraphs; headings and paragraphs hold text.
    const holds = ["BLOCKQUOTE", "LI", "TD", "TH"].includes(tag);
    const body = inside(e, holds);
    if (tag === "P" || /^H\d$/.test(tag)) return body.replace(/<br>/g, "").trim() ? `<${name}>${body.trim()}</${name}>` : "";
    if (!body.trim() && tag !== "TD" && tag !== "TH") return "";
    return `<${name}>${body.trim()}</${name}>`;
  };
  const inline = (e: Element, tag: string): string => {
    if (tag === "BR") return "<br>";
    if (tag === "IMG") {
      // Only pictures inside the file: one on a server would be fetched every time the note opens.
      const src = e.getAttribute("src") ?? "";
      return /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/.test(src) ? `<img src="${src.replace(/\s/g, "")}" alt="${esc(e.getAttribute("alt") ?? "")}">` : "";
    }
    const note = tag === "SUP" ? e.getAttribute("data-note") : null;
    if (note) return `<sup data-note="${esc(note)}"></sup>`;
    const body = inside(e, false);
    if (!body) return "";
    if (tag === "A") {
      const href = safeLink(e.getAttribute("href") ?? "", base);
      return href ? `<a href="${esc(href)}">${body}</a>` : body;
    }
    return KEEP[tag] ? `<${KEEP[tag]}>${body}</${KEEP[tag]}>` : body;
  };
  return inside(root, true);
}
