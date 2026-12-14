import { strFromU8, unzipSync } from "fflate";
import {
  buildManuscript,
  HtmlRuns,
  type DocumentImport,
  type Para,
} from "./structure";

/**
 * Rebuilds a manuscript from a Word file (.docx).
 * Unlike a PDF, a .docx already has paragraphs, italics and heading styles; footnotes and endnotes
 * become notes in the text. Chapters and scenes: see buildManuscript.
 */

const kids = (el: Element) => [...el.children];
const child = (el: Element | undefined, name: string) =>
  el ? kids(el).find((c) => c.localName === name) : undefined;
const val = (el: Element | undefined) =>
  el?.getAttribute("w:val") ?? el?.getAttribute("val") ?? null;
/** A toggle such as <w:i/> or <w:i w:val="0"/>. */
const on = (el: Element | undefined) =>
  !!el && !["0", "false", "off"].includes(val(el) ?? "");

interface Style {
  name: string;
  basedOn: string | null;
  level: number | null; // 0 = Title, 1 = Heading 1, …
  italic?: boolean;
  bold?: boolean;
}

function readStyles(xml: string | null) {
  const styles = new Map<string, Style>();
  if (!xml) return styles;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  for (const s of [...doc.getElementsByTagName("w:style")]) {
    const id = s.getAttribute("w:styleId");
    if (!id) continue;
    const name = (val(child(s, "name")) ?? id).toLowerCase();
    const outline = val(child(child(s, "pPr"), "outlineLvl"));
    const heading = /^heading\s*(\d)$/.exec(name);
    const rPr = child(s, "rPr");
    styles.set(id, {
      name,
      basedOn: val(child(s, "basedOn")),
      level:
        name === "title"
          ? 0
          : heading
            ? Number(heading[1])
            : outline !== null && Number(outline) < 9
              ? Number(outline) + 1
              : null,
      italic: child(rPr, "i") ? on(child(rPr, "i")) : undefined,
      bold: child(rPr, "b") ? on(child(rPr, "b")) : undefined,
    });
  }
  return styles;
}

/** A style's property, following basedOn. */
function resolve<K extends "level" | "italic" | "bold">(
  styles: Map<string, Style>,
  id: string | null,
  key: K,
): Style[K] | undefined {
  for (
    let i = 0, s = id ? styles.get(id) : undefined;
    s && i < 10;
    i++, s = s.basedOn ? styles.get(s.basedOn) : undefined
  ) {
    if (s[key] !== undefined && s[key] !== null) return s[key];
  }
  return undefined;
}

function readNotes(xml: string | null) {
  const notes = new Map<string, string>();
  if (!xml) return notes;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  for (const tag of ["w:footnote", "w:endnote"]) {
    for (const n of [...doc.getElementsByTagName(tag)]) {
      const type = n.getAttribute("w:type");
      if (type && type !== "normal") continue; // separators
      const text = [...n.getElementsByTagName("w:t")]
        .map((t) => t.textContent ?? "")
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      notes.set(`${tag}:${n.getAttribute("w:id")}`, text);
    }
  }
  return notes;
}

function readParagraph(
  p: Element,
  styles: Map<string, Style>,
  notes: Map<string, string>,
): Para {
  const pStyle = val(child(child(p, "pPr"), "pStyle"));
  const outline = val(child(child(p, "pPr"), "outlineLvl"));
  const level =
    resolve(styles, pStyle, "level") ??
    (outline !== null && Number(outline) < 9 ? Number(outline) + 1 : null);
  const out = new HtmlRuns();
  const run = (r: Element) => {
    const rPr = child(r, "rPr");
    const rStyle = val(child(rPr, "rStyle"));
    const italic = child(rPr, "i")
      ? on(child(rPr, "i"))
      : (resolve(styles, rStyle, "italic") ??
        resolve(styles, pStyle, "italic") ??
        false);
    const bold = child(rPr, "b")
      ? on(child(rPr, "b"))
      : (resolve(styles, rStyle, "bold") ?? false);
    for (const c of kids(r)) {
      switch (c.localName) {
        case "t":
          out.put(c.textContent ?? "", italic, bold);
          break;
        case "tab":
          out.put(" ", italic, bold);
          break;
        case "noBreakHyphen":
          out.put("‑", italic, bold);
          break;
        case "br":
          if (
            !c.getAttribute("w:type") ||
            c.getAttribute("w:type") === "textWrapping"
          ) {
            out.lineBreak();
          }
          break;
        case "footnoteReference":
        case "endnoteReference": {
          const note = notes.get(
            `w:${c.localName.replace("Reference", "")}:${c.getAttribute("w:id")}`,
          );
          if (note !== undefined) {
            out.note(note);
          }
          break;
        }
      }
    }
  };
  const walk = (el: Element) => {
    for (const c of kids(el)) {
      if (c.localName === "r") run(c);
      // Tracked deletions are not part of the text; insertions, links and fields are.
      else if (
        [
          "hyperlink",
          "ins",
          "moveTo",
          "smartTag",
          "sdt",
          "sdtContent",
          "fldSimple",
          "customXml",
        ].includes(c.localName)
      )
        walk(c);
    }
  };
  walk(p);
  return out.done(level);
}

export function importDocx(
  bytes: Uint8Array,
  fallbackTitle: string,
): DocumentImport {
  const files = unzipSync(bytes, {
    filter: (f) =>
      /^word\/(document|styles|footnotes|endnotes)\.xml$/.test(f.name),
  });
  const read = (n: string) =>
    files[`word/${n}.xml`] ? strFromU8(files[`word/${n}.xml`]) : null;
  const main = read("document");
  if (!main) throw new Error("Not a Word document");
  const styles = readStyles(read("styles"));
  const notes = readNotes(read("footnotes"));
  for (const [k, v] of readNotes(read("endnotes"))) notes.set(k, v);

  const doc = new DOMParser().parseFromString(main, "application/xml");
  const body = doc.getElementsByTagName("w:body")[0];
  // Paragraphs in order, including those inside tables and content controls.
  const paras: Para[] = body
    ? [...body.getElementsByTagName("w:p")].map((p) =>
        readParagraph(p, styles, notes),
      )
    : [];
  return buildManuscript(paras, fallbackTitle, "docx");
}
