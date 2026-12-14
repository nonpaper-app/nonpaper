import { strFromU8, unzipSync } from "fflate";
import {
  buildManuscript,
  HtmlRuns,
  type DocumentImport,
  type Para,
} from "./structure";

/**
 * Rebuilds a manuscript from an OpenDocument text (.odt: LibreOffice, OpenOffice, and Google Docs'
 * download). Headings carry their outline level; italics and bold live in automatic styles;
 * footnotes and endnotes sit in the text as <text:note>. Chapters and scenes: see buildManuscript.
 */

interface Style {
  parent: string | null;
  level: number | null; // 0 = Title
  italic?: boolean;
  bold?: boolean;
}

function readStyles(xmls: (string | null)[]) {
  const styles = new Map<string, Style>();
  for (const xml of xmls) {
    if (!xml) continue;
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    for (const s of [...doc.getElementsByTagName("style:style")]) {
      const name = s.getAttribute("style:name");
      if (!name) continue;
      const display = (
        s.getAttribute("style:display-name") ?? name.replace(/_20_/g, " ")
      ).toLowerCase();
      const heading = /^heading\s*(\d)$/.exec(display);
      const outline = s.getAttribute("style:default-outline-level");
      const tp = [...s.children].find((c) => c.localName === "text-properties");
      const style = tp?.getAttribute("fo:font-style");
      const weight = tp?.getAttribute("fo:font-weight");
      styles.set(name, {
        parent: s.getAttribute("style:parent-style-name"),
        level:
          display === "title"
            ? 0
            : heading
              ? Number(heading[1])
              : outline
                ? Number(outline)
                : null,
        italic: style ? style === "italic" || style === "oblique" : undefined,
        bold: weight ? weight === "bold" || Number(weight) >= 600 : undefined,
      });
    }
  }
  return styles;
}

function resolve<K extends "level" | "italic" | "bold">(
  styles: Map<string, Style>,
  name: string | null,
  key: K,
): Style[K] | undefined {
  for (
    let i = 0, s = name ? styles.get(name) : undefined;
    s && i < 10;
    i++, s = s.parent ? styles.get(s.parent) : undefined
  ) {
    if (s[key] !== undefined && s[key] !== null) return s[key];
  }
  return undefined;
}

const noteText = (note: Element) => {
  const body = [...note.children].find((c) => c.localName === "note-body");
  return (body?.textContent ?? "").replace(/\s+/g, " ").trim();
};

function readParagraph(p: Element, styles: Map<string, Style>): Para {
  const pStyle = p.getAttribute("text:style-name");
  const outline =
    p.localName === "h"
      ? Number(p.getAttribute("text:outline-level") ?? 1)
      : null;
  const level = outline ?? resolve(styles, pStyle, "level") ?? null;
  const out = new HtmlRuns();
  const walk = (el: Element, italic: boolean, bold: boolean) => {
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3) {
        out.put((n.textContent ?? "").replace(/\s+/g, " "), italic, bold);
        continue;
      }
      if (n.nodeType !== 1) continue;
      const c = n as Element;
      switch (c.localName) {
        case "span": {
          const st = c.getAttribute("text:style-name");
          walk(
            c,
            resolve(styles, st, "italic") ?? italic,
            resolve(styles, st, "bold") ?? bold,
          );
          break;
        }
        case "a":
        case "meta":
          walk(c, italic, bold);
          break;
        case "s":
          out.put(
            " ".repeat(Number(c.getAttribute("text:c") ?? 1)),
            italic,
            bold,
          );
          break;
        case "tab":
          out.put(" ", italic, bold);
          break;
        case "line-break":
          out.lineBreak();
          break;
        case "note":
          out.note(noteText(c));
          break;
        // Bookmarks, change marks, page breaks, frames: not text.
      }
    }
  };
  walk(
    p,
    resolve(styles, pStyle, "italic") ?? false,
    resolve(styles, pStyle, "bold") ?? false,
  );
  return out.done(level);
}

export function importOdt(
  bytes: Uint8Array,
  fallbackTitle: string,
): DocumentImport {
  const files = unzipSync(bytes, {
    filter: (f) => f.name === "content.xml" || f.name === "styles.xml",
  });
  const content = files["content.xml"] ? strFromU8(files["content.xml"]) : null;
  if (!content) throw new Error("Not an OpenDocument text");
  const styles = readStyles([
    files["styles.xml"] ? strFromU8(files["styles.xml"]) : null,
    content,
  ]);
  const doc = new DOMParser().parseFromString(content, "application/xml");
  const text = doc.getElementsByTagName("office:text")[0];
  const paras: Para[] = [];
  // Paragraphs and headings in document order; those inside notes belong to the note, and
  // tracked deletions are not part of the text.
  const visit = (el: Element) => {
    for (const c of [...el.children]) {
      if (c.localName === "p" || c.localName === "h")
        paras.push(readParagraph(c, styles));
      else if (
        !["note", "tracked-changes", "sequence-decls"].includes(c.localName)
      )
        visit(c);
    }
  };
  if (text) visit(text);
  return buildManuscript(paras, fallbackTitle, "odt");
}
