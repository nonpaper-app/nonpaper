import { escapeXmlText, HtmlRuns, type Para } from "./structure";

/**
 * Reads RTF into paragraphs: text, italics, bold, line breaks and footnotes.
 * Made for the RTF that Scrivener writes (each document of a .scriv is a content.rtf), which is Cocoa RTF;
 * Word's RTF reads the same way. Fonts, sizes, colours and layout are left behind on purpose:
 * Nonpaper sets the type itself.
 */

/** Groups whose content is not text. Any group starting with \* is skipped too. */
const SKIP = new Set([
  "fonttbl", "colortbl", "expandedcolortbl", "stylesheet", "info", "pict", "object", "header", "footer",
  "headerl", "headerr", "headerf", "footerl", "footerr", "footerf", "listtable", "listoverridetable",
  "generator", "xmlnstbl", "themedata", "datastore", "latentstyles", "rsidtbl", "mmathPr", "fldinst",
  "nonshppict", "bkmkstart", "bkmkend", "revtbl", "pgdsctbl",
]);

const SYMBOLS: Record<string, string> = {
  emdash: "—", endash: "–", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”", bullet: "•", tab: "\t",
  emspace: " ", enspace: " ", qmspace: " ",
};

interface State {
  italic: boolean;
  bold: boolean;
  skip: boolean;
  /** Inside a footnote: its text goes to the note, not to the paragraph. */
  note: boolean;
  /** Characters to skip after \uN (set by \ucN). */
  uc: number;
}

/** Windows-1252 from 0x80 to 0x9F (some runtimes decode it as Latin-1, where these are control codes). */
const CP1252 = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ";

interface Decoder {
  decode(b: Uint8Array): string;
}

function decoderFor(codepage: number): Decoder {
  if (codepage === 1252)
    return { decode: (b) => Array.from(b, (x) => (x >= 0x80 && x <= 0x9f ? CP1252[x - 0x80] : String.fromCharCode(x))).join("") };
  const name = codepage === 10000 ? "macintosh" : codepage === 65001 ? "utf-8" : `windows-${codepage}`;
  try {
    return new TextDecoder(name);
  } catch {
    return decoderFor(1252);
  }
}

export function rtfToParas(rtf: string): Para[] {
  const paras: Para[] = [];
  let runs = new HtmlRuns();
  let state: State = { italic: false, bold: false, skip: false, note: false, uc: 1 };
  const stack: State[] = [];
  let decoder: Decoder = decoderFor(1252);
  let noteText = "";
  /** Fallback characters still to skip after a \uN. */
  let pendingSkip = 0;
  /** Bytes from \'hh escapes, decoded together so that multi-byte code pages work. */
  let bytes: number[] = [];

  const flushBytes = () => {
    if (!bytes.length) return;
    const s = decoder.decode(new Uint8Array(bytes));
    bytes = [];
    put(s);
  };
  const put = (s: string) => {
    if (state.skip || !s) return;
    if (state.note) noteText += s;
    else runs.put(s, state.italic, state.bold);
  };
  const endPara = () => {
    flushBytes();
    if (state.skip) return;
    if (state.note) {
      noteText += " ";
      return;
    }
    const p = runs.done(null);
    if (p.text || p.notes) paras.push(p);
    runs = new HtmlRuns();
  };

  let i = 0;
  let groupStart = false;
  while (i < rtf.length) {
    const c = rtf[i];
    if (c === "{") {
      flushBytes();
      stack.push(state);
      state = { ...state };
      groupStart = true;
      i++;
      continue;
    }
    if (c === "}") {
      flushBytes();
      const wasNote = state.note && !(stack[stack.length - 1]?.note ?? false);
      state = stack.pop() ?? state;
      if (wasNote) {
        runs.note(noteText.replace(/\s+/g, " ").trim());
        noteText = "";
      }
      groupStart = false;
      i++;
      continue;
    }
    if (c === "\\") {
      const next = rtf[i + 1];
      // Control symbols.
      if (next === "\\" || next === "{" || next === "}") {
        flushBytes();
        if (pendingSkip > 0) pendingSkip--;
        else put(next);
        i += 2;
        groupStart = false;
        continue;
      }
      if (next === "'") {
        const hex = parseInt(rtf.slice(i + 2, i + 4), 16);
        i += 4;
        groupStart = false;
        if (pendingSkip > 0) {
          pendingSkip--;
          continue;
        }
        if (!Number.isNaN(hex)) bytes.push(hex);
        continue;
      }
      if (next === "*") {
        if (groupStart) state.skip = true;
        i += 2;
        continue;
      }
      if (next === "\n" || next === "\r") {
        endPara();
        i += 2;
        continue;
      }
      if (next === "~") {
        put(" ");
        i += 2;
        continue;
      }
      if (next === "_") {
        put("‑");
        i += 2;
        continue;
      }
      if (next === "-" || next === ":" || next === "|") {
        i += 2;
        continue;
      }
      // Control word: letters, optional signed number, optional space delimiter.
      const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i + 1, i + 40));
      if (!m) {
        i++;
        continue;
      }
      i += 1 + m[0].length;
      const word = m[1];
      const arg = m[2] === undefined ? undefined : Number(m[2]);
      const first = groupStart;
      groupStart = false;
      if (word !== "u") flushBytes();
      if (first && SKIP.has(word)) {
        state.skip = true;
        continue;
      }
      switch (word) {
        case "ansicpg":
          if (arg !== undefined) decoder = decoderFor(arg);
          break;
        case "uc":
          state.uc = arg ?? 1;
          break;
        case "u": {
          flushBytes();
          const code = arg === undefined ? 0 : arg < 0 ? arg + 65536 : arg;
          put(String.fromCharCode(code));
          pendingSkip = state.uc;
          break;
        }
        case "par":
        case "sect":
        case "page":
          endPara();
          break;
        case "line":
          if (state.note) noteText += " ";
          else if (!state.skip) runs.lineBreak();
          break;
        case "i":
          state.italic = arg !== 0;
          break;
        case "b":
          state.bold = arg !== 0;
          break;
        case "plain":
          state.italic = state.bold = false;
          break;
        case "footnote":
          state.note = true;
          noteText = "";
          break;
        case "chftn":
          break;
        default:
          if (word in SYMBOLS) put(SYMBOLS[word]);
      }
      continue;
    }
    groupStart = false;
    if (c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (pendingSkip > 0) {
      pendingSkip--;
      i++;
      continue;
    }
    flushBytes();
    put(c);
    i++;
  }
  endPara();
  return paras;
}

/** Plain text of an RTF document (a synopsis, a note), paragraphs separated by blank lines. */
export const rtfToText = (rtf: string) =>
  rtfToParas(rtf)
    .map((p) => p.text)
    .join("\n\n");

/* ---------- RTF to editor HTML ---------- */

/**
 * The full reader, for documents that come into Nonpaper whole (a Scrivener project): besides italics and
 * bold it keeps underline, strike, superscript and subscript, alignment, lists, tables, links, pictures
 * (PNG and JPEG), footnotes, Scrivener's comments and inline notes, and its paragraph styles
 * (headings and block quotes). Fonts, sizes and colours stay behind, as in rtfToParas.
 */

/** A comment of Scrivener's (content.comments), anchored in the text by a scrivcmt:// link. */
export interface RtfComment {
  text: string;
  color: string;
  /** Scrivener's linked footnotes are comments marked as footnotes. */
  footnote: boolean;
}

export interface RtfHtmlOptions {
  /** Scrivener comments and linked footnotes, by id. */
  comments?: Record<string, RtfComment>;
  /** Names of the paragraph styles that <$Scr_Ps::n> markers point at (content.styles), in order. */
  styleNames?: string[];
  /** An href for a Scrivener document link (scrivlnk://UUID); without one the link keeps only its text. */
  internalLink?: (uuid: string) => string | undefined;
}

export interface RtfHtmlStats {
  comments: number;
  footnotes: number;
  annotations: number;
  images: number;
  /** Pictures in a format the editor cannot show (WMF, EMF, PICT…), left out. */
  unsupportedImages: number;
  /** Scrivener document links that became plain text. */
  internalLinks: number;
  links: number;
}

export interface RtfHtml {
  html: string;
  /** Plain text, paragraphs separated by blank lines. */
  text: string;
  stats: RtfHtmlStats;
}

interface Field {
  n: number;
  inst: string;
  hasResult: boolean;
  /** Its linked footnote is already written. */
  done?: boolean;
  /** Already counted in the stats. */
  counted?: boolean;
}

interface Fmt {
  i: boolean;
  b: boolean;
  u: boolean;
  s: boolean;
  sup: boolean;
  sub: boolean;
  field?: Field;
  /** An inline annotation's colour. */
  annot?: string;
}

interface ParaProps {
  align?: "center" | "right" | "justify";
  ls: number;
  ilvl: number;
  intbl: boolean;
}

interface Pict {
  hex: string[];
  type: string;
}

type Atom =
  | { k: "c"; ch: string; f: Fmt }
  | { k: "br" }
  | { k: "img"; src: string }
  | { k: "note"; text: string }
  | { k: "anchor"; field: Field }
  | { k: "par"; p: ParaProps; marker: string; cell: boolean }
  | { k: "row" }
  | { k: "style"; open: boolean; kind: string; n: number };

type Dest = "text" | "fldinst" | "pict" | "listtext" | "footnote";

interface HState {
  fmt: Fmt;
  para: ParaProps;
  skip: boolean;
  dest: Dest;
  uc: number;
  field?: Field;
  pict?: Pict;
}

const PLAIN: Fmt = { i: false, b: false, u: false, s: false, sup: false, sub: false };
const PARD: ParaProps = { ls: 0, ilvl: 0, intbl: false };

/** Groups the full reader skips. Unlike rtfToParas it reads fldinst, pict and listtext. */
const SKIP_HTML = new Set([...SKIP].filter((w) => w !== "fldinst" && w !== "pict"));

function hexToBase64(hex: string) {
  let bin = "";
  for (let k = 0; k + 1 < hex.length; k += 2) bin += String.fromCharCode(parseInt(hex.slice(k, k + 2), 16));
  return btoa(bin);
}

/** "#rrggbb" from Scrivener's "0.99 0.95 0.75" (or three numbers given separately). */
export function floatColor(r: number, g: number, b: number) {
  const h = (x: number) =>
    Math.round(Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

const HEX_RUN = /[0-9a-fA-F\s]+/y;

function tokenize(rtf: string): Atom[] {
  const atoms: Atom[] = [];
  let state: HState = { fmt: PLAIN, para: PARD, skip: false, dest: "text", uc: 1 };
  const stack: HState[] = [];
  let decoder: Decoder = decoderFor(1252);
  let pendingSkip = 0;
  let bytes: number[] = [];
  let noteText = "";
  let marker = "";
  let fields = 0;

  const flushBytes = () => {
    if (!bytes.length) return;
    const s = decoder.decode(new Uint8Array(bytes));
    bytes = [];
    put(s);
  };
  const put = (s: string) => {
    if (state.skip || !s) return;
    switch (state.dest) {
      case "fldinst":
        if (state.field) state.field.inst += s;
        return;
      case "pict":
        state.pict?.hex.push(s.replace(/[^0-9a-fA-F]/g, ""));
        return;
      case "listtext":
        marker += s;
        return;
      case "footnote":
        noteText += s;
        return;
    }
    const f = state.fmt;
    if (f.field) f.field.hasResult = true;
    for (let k = 0; k < s.length; k++) atoms.push({ k: "c", ch: s[k], f });
  };
  const endPara = (cell = false) => {
    flushBytes();
    if (state.skip) return;
    if (state.dest === "footnote") {
      noteText += " ";
      return;
    }
    if (state.dest !== "text") return;
    atoms.push({ k: "par", p: state.para, marker: marker.trim(), cell });
    marker = "";
  };
  const setFmt = (patch: Partial<Fmt>) => (state.fmt = { ...state.fmt, ...patch });
  const setPara = (patch: Partial<ParaProps>) => (state.para = { ...state.para, ...patch });

  let i = 0;
  let groupStart = false;
  while (i < rtf.length) {
    const c = rtf[i];
    if (c === "{") {
      flushBytes();
      stack.push(state);
      state = { ...state };
      groupStart = true;
      i++;
      continue;
    }
    if (c === "}") {
      flushBytes();
      const closed = state;
      state = stack.pop() ?? state;
      if (closed.dest === "footnote" && state.dest !== "footnote") {
        atoms.push({ k: "note", text: noteText.replace(/\s+/g, " ").trim() });
        noteText = "";
      }
      if (closed.pict && closed.pict !== state.pict && !closed.skip) {
        const hex = closed.pict.hex.join("");
        const mime = closed.pict.type === "png" ? "image/png" : closed.pict.type === "jpeg" ? "image/jpeg" : "";
        atoms.push(mime && hex.length > 16 ? { k: "img", src: `data:${mime};base64,${hexToBase64(hex)}` } : { k: "img", src: "" });
      }
      if (closed.field && closed.field !== state.field && !closed.field.hasResult && !closed.skip)
        atoms.push({ k: "anchor", field: closed.field });
      groupStart = false;
      i++;
      continue;
    }
    if (c === "\\") {
      const next = rtf[i + 1];
      if (next === "\\" || next === "{" || next === "}") {
        flushBytes();
        if (pendingSkip > 0) pendingSkip--;
        else put(next);
        i += 2;
        groupStart = false;
        continue;
      }
      if (next === "'") {
        const hex = parseInt(rtf.slice(i + 2, i + 4), 16);
        i += 4;
        groupStart = false;
        if (pendingSkip > 0) {
          pendingSkip--;
          continue;
        }
        if (!Number.isNaN(hex)) bytes.push(hex);
        continue;
      }
      if (next === "*") {
        if (groupStart) state.skip = true;
        i += 2;
        continue;
      }
      if (next === "\n" || next === "\r") {
        endPara();
        i += 2;
        continue;
      }
      if (next === "~") {
        put(" ");
        i += 2;
        continue;
      }
      if (next === "_") {
        put("‑");
        i += 2;
        continue;
      }
      if (next === "-" || next === ":" || next === "|") {
        i += 2;
        continue;
      }
      const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i + 1, i + 40));
      if (!m) {
        i++;
        continue;
      }
      i += 1 + m[0].length;
      const word = m[1];
      const arg = m[2] === undefined ? undefined : Number(m[2]);
      const first = groupStart;
      groupStart = false;
      if (word !== "u") flushBytes();
      if (word === "bin") {
        i += arg ?? 0;
        continue;
      }
      if (first && SKIP_HTML.has(word)) {
        state.skip = true;
        continue;
      }
      switch (word) {
        case "ansicpg":
          if (arg !== undefined) decoder = decoderFor(arg);
          break;
        case "uc":
          state.uc = arg ?? 1;
          break;
        case "u": {
          flushBytes();
          const code = arg === undefined ? 0 : arg < 0 ? arg + 65536 : arg;
          put(String.fromCharCode(code));
          pendingSkip = state.uc;
          break;
        }
        // Destinations.
        case "field":
          state.field = { n: ++fields, inst: "", hasResult: false };
          break;
        case "fldinst":
          state.skip = !!stack[stack.length - 1]?.skip;
          state.dest = "fldinst";
          break;
        case "fldrslt":
          if (state.field) setFmt({ field: state.field });
          break;
        case "shppict":
          state.skip = !!stack[stack.length - 1]?.skip;
          break;
        case "pict":
          state.dest = "pict";
          state.pict = { hex: [], type: "" };
          break;
        case "pngblip":
          if (state.pict) state.pict.type = "png";
          break;
        case "jpegblip":
          if (state.pict) state.pict.type = "jpeg";
          break;
        case "listtext":
        case "pntext":
          if (first) {
            state.dest = "listtext";
            marker = "";
          }
          break;
        case "footnote":
          state.dest = "footnote";
          noteText = "";
          break;
        // Paragraphs.
        case "par":
        case "sect":
        case "page":
          endPara();
          break;
        case "cell":
        case "nestcell":
          endPara(true);
          break;
        case "row":
        case "nestrow":
          if (state.dest === "text" && !state.skip) atoms.push({ k: "row" });
          break;
        case "line":
          if (state.dest === "footnote") noteText += " ";
          else if (state.dest === "text" && !state.skip) atoms.push({ k: "br" });
          break;
        case "pard":
          state.para = PARD;
          break;
        case "ql":
          setPara({ align: undefined });
          break;
        case "qc":
          setPara({ align: "center" });
          break;
        case "qr":
          setPara({ align: "right" });
          break;
        case "qj":
          setPara({ align: "justify" });
          break;
        case "ls":
          setPara({ ls: arg ?? 0 });
          break;
        case "ilvl":
          setPara({ ilvl: arg ?? 0 });
          break;
        case "intbl":
          setPara({ intbl: true });
          break;
        // Characters.
        case "plain":
          setFmt({ i: false, b: false, u: false, s: false, sup: false, sub: false });
          break;
        case "i":
          setFmt({ i: arg !== 0 });
          break;
        case "b":
          setFmt({ b: arg !== 0 });
          break;
        case "ulnone":
          setFmt({ u: false });
          break;
        case "strike":
        case "striked":
          setFmt({ s: arg !== 0 });
          break;
        case "super":
          setFmt({ sup: arg !== 0, sub: false });
          break;
        case "sub":
          setFmt({ sub: arg !== 0, sup: false });
          break;
        case "nosupersub":
          setFmt({ sup: false, sub: false });
          break;
        case "chftn":
          break;
        default:
          // \ul, \uld, \uldb, \ulw, \ulwave…: underline; \ulc is its colour.
          if (word.startsWith("ul") && word !== "ulc") setFmt({ u: arg !== 0 });
          else if (word === "tab") put("\t");
          else if (word in SYMBOLS) put(SYMBOLS[word]);
      }
      continue;
    }
    groupStart = false;
    if (state.dest === "pict" && !state.skip && state.pict) {
      // Picture data: long runs of hex digits, read in one go.
      HEX_RUN.lastIndex = i;
      const m = HEX_RUN.exec(rtf);
      if (m) {
        state.pict.hex.push(m[0].replace(/\s+/g, ""));
        i += m[0].length;
        continue;
      }
    }
    if (c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (pendingSkip > 0) {
      pendingSkip--;
      i++;
      continue;
    }
    flushBytes();
    put(c);
    i++;
  }
  flushBytes();
  const last = atoms[atoms.length - 1];
  if (last && last.k !== "par" && last.k !== "row")
    atoms.push({ k: "par", p: state.para, marker: marker.trim(), cell: false });
  return atoms;
}

const INLINE_FN = /\{\\Scrv_fn=([\s\S]*?)\\end_Scrv_fn\}/g;
const INLINE_ANNOT =
  /\{\\Scrv_annot(?:\s*\\color=\{\\R=([\d.]+)\\G=([\d.]+)\\B=([\d.]+)\})?\s*\\text=([\s\S]*?)\\end_Scrv_annot\}/g;
const STYLE_MARK = /<(!?)\$Scr_([A-Za-z]+)::(\d+)>/g;

/**
 * Scrivener writes some things as plain text inside the RTF: inline footnotes and annotations
 * ({\Scrv_fn=…\end_Scrv_fn}) and the start and end of its styles (<$Scr_H::1> … <!$Scr_H::1>).
 * They are found in the text and turned into notes, annotated runs and style markers.
 */
function scrivenerMarks(atoms: Atom[], stats: RtfHtmlStats): Atom[] {
  const s = atoms.map((a) => (a.k === "c" ? a.ch : "\u0000")).join("");
  if (!s.includes("Scr")) return atoms;
  const drop = new Uint8Array(atoms.length);
  const put = new Map<number, Atom>();
  const recolor = new Map<number, string>();
  for (const m of s.matchAll(INLINE_FN)) {
    const start = m.index!;
    const innerStart = start + "{\\Scrv_fn=".length;
    let text = "";
    for (let k = innerStart; k < innerStart + m[1].length; k++) {
      const a = atoms[k];
      text += a.k === "c" ? a.ch : a.k === "par" || a.k === "br" ? " " : "";
    }
    drop.fill(1, start, start + m[0].length);
    put.set(start, { k: "note", text: text.replace(STYLE_MARK, "").replace(/\s+/g, " ").trim() });
  }
  for (const m of s.matchAll(INLINE_ANNOT)) {
    const start = m.index!;
    if (drop[start]) continue;
    const inner = m[4];
    const innerStart = start + m[0].length - inner.length - "\\end_Scrv_annot}".length;
    const color = m[1] !== undefined ? floatColor(Number(m[1]), Number(m[2]), Number(m[3])) : "#d04a02";
    drop.fill(1, start, innerStart);
    drop.fill(1, innerStart + inner.length, start + m[0].length);
    for (let k = innerStart; k < innerStart + inner.length; k++) recolor.set(k, color);
    stats.annotations++;
  }
  for (const m of s.matchAll(STYLE_MARK)) {
    const start = m.index!;
    if (drop[start]) continue;
    drop.fill(1, start, start + m[0].length);
    put.set(start, { k: "style", open: m[1] !== "!", kind: m[2], n: Number(m[3]) });
  }
  const out: Atom[] = [];
  const annotFmt = new Map<Fmt, Map<string, Fmt>>();
  atoms.forEach((a, k) => {
    const p = put.get(k);
    if (p) out.push(p);
    if (drop[k]) return;
    const color = recolor.get(k);
    if (color && a.k === "c") {
      let byColor = annotFmt.get(a.f);
      if (!byColor) annotFmt.set(a.f, (byColor = new Map()));
      let f = byColor.get(color);
      if (!f) byColor.set(color, (f = { ...a.f, annot: color }));
      out.push({ ...a, f });
    } else out.push(a);
  });
  return out;
}

interface Block {
  inl: Atom[];
  p: ParaProps;
  marker: string;
  cell: boolean;
  heading?: 2 | 3;
  quote?: boolean;
  styled: boolean;
}

type Item = Block | { row: true };

const fmtKey = (f: Fmt) =>
  `${+f.i}${+f.b}${+f.u}${+f.s}${+f.sup}${+f.sub}:${f.field?.n ?? ""}:${f.annot ?? ""}`;

const attrEsc = (s: string) => escapeXmlText(s).replace(/\n/g, "&#10;");

function hyperlink(inst: string) {
  const m = /HYPERLINK\s+"([^"]*)"/.exec(inst) ?? /HYPERLINK\s+(\S+)/.exec(inst);
  return m?.[1];
}

const BULLETS: Record<string, string> = { "◦": "circle", "○": "circle", "◊": "diamond", "◆": "diamond", "▪": "square", "■": "square", "–": "dash", "-": "dash", "—": "dash", "✓": "check", "✔": "check" };

/** The opening tag of a list from the marker Scrivener or Word wrote before its first item ("1.", "a)", "•"). */
function listTag(marker: string): { tag: "ul" | "ol"; open: string } {
  const m = /^\(?([0-9]+|[a-zA-Z]+)([.)])?$/.exec(marker);
  if (m) {
    const body = m[1];
    let type = "";
    let start = 1;
    if (/^\d+$/.test(body)) start = Number(body);
    else if (/^[ivxlc]+$/i.test(body) && body.toLowerCase() === "i") type = body;
    else if (/^[a-z]$/i.test(body)) {
      type = body === body.toLowerCase() ? "a" : "A";
      start = body.toLowerCase().charCodeAt(0) - 96;
    } else return { tag: "ul", open: "<ul>" };
    const attrs = `${type ? ` type="${type}"` : ""}${m[2] === ")" ? ' data-suffix=")"' : ""}${start > 1 ? ` start="${start}"` : ""}`;
    return { tag: "ol", open: `<ol${attrs}>` };
  }
  const bullet = BULLETS[marker];
  return { tag: "ul", open: bullet ? `<ul data-marker="${bullet}">` : "<ul>" };
}

export function rtfToHtml(rtf: string, opts: RtfHtmlOptions = {}): RtfHtml {
  const stats: RtfHtmlStats = { comments: 0, footnotes: 0, annotations: 0, images: 0, unsupportedImages: 0, internalLinks: 0, links: 0 };
  const atoms = scrivenerMarks(tokenize(rtf), stats);

  // Atoms to blocks, with the style that is open where each paragraph's text begins.
  const items: Item[] = [];
  const open = new Map<string, number>();
  let blk: Block = { inl: [], p: PARD, marker: "", cell: false, styled: false };
  const styleOf = (b: Block) => {
    b.styled = true;
    const ps = open.get("Ps");
    const name = ps !== undefined ? (opts.styleNames?.[ps] ?? "") : "";
    if (/^(title|titolo)$/i.test(name) || /heading\s*1|titolo\s*1/i.test(name)) b.heading = 2;
    else if (/heading\s*\d|titolo\s*\d|subtitle|sottotitolo/i.test(name)) b.heading = 3;
    else if (/quote|citazione|citation/i.test(name)) b.quote = true;
    else if (open.has("H")) b.heading = open.get("H")! <= 1 ? 2 : 3;
  };
  for (const a of atoms) {
    if (a.k === "style") {
      if (a.open) open.set(a.kind, a.n);
      else if (open.get(a.kind) === a.n) open.delete(a.kind);
      continue;
    }
    if (a.k === "row") {
      items.push({ row: true });
      continue;
    }
    if (a.k === "par") {
      if (!blk.styled) styleOf(blk);
      items.push({ ...blk, p: a.p, marker: a.marker, cell: a.cell });
      blk = { inl: [], p: PARD, marker: "", cell: false, styled: false };
      continue;
    }
    if (!blk.styled && !(a.k === "c" && /\s/.test(a.ch))) styleOf(blk);
    blk.inl.push(a);
  }
  if (blk.inl.length) {
    if (!blk.styled) styleOf(blk);
    items.push(blk);
  }

  const texts: string[] = [];
  const renderInline = (inl: Atom[]) => {
    let a0 = 0;
    let a1 = inl.length;
    const blank = (a: Atom) => a.k === "c" && /\s/.test(a.ch);
    while (a0 < a1 && blank(inl[a0])) a0++;
    while (a1 > a0 && blank(inl[a1 - 1])) a1--;
    let html = "";
    let text = "";
    let run = "";
    let runFmt: Fmt | null = null;
    let runKey = "";
    const noteFor = (f: Field | undefined) => {
      if (!f || f.done) return;
      const id = /scrivcmt:\/\/([^"\s]+)/.exec(f.inst)?.[1];
      const c = id ? opts.comments?.[id] : undefined;
      if (c?.footnote) {
        f.done = true;
        html += `<sup data-note="${attrEsc(c.text.replace(/\s+/g, " ").trim())}"></sup>`;
        stats.footnotes++;
      }
    };
    const flush = () => {
      if (runFmt && run) {
        const f = runFmt;
        let open = "";
        let close = "";
        const wrap = (o: string, c: string) => {
          open += o;
          close = c + close;
        };
        const field = f.field;
        if (field) {
          const href = hyperlink(field.inst);
          const cmt = /^scrivcmt:\/\/(.+)$/.exec(href ?? "")?.[1];
          const lnk = /^scrivlnk:\/\/(.+)$/.exec(href ?? "")?.[1];
          const counted = field.counted;
          field.counted = true;
          if (cmt) {
            const c = opts.comments?.[cmt];
            if (c && !c.footnote) {
              wrap(`<span data-comment="${attrEsc(cmt)}" data-comment-text="${attrEsc(c.text)}" data-color="${attrEsc(c.color)}">`, "</span>");
              if (!counted) stats.comments++;
            }
          } else if (lnk) {
            const to = opts.internalLink?.(lnk);
            if (to) wrap(`<a href="${attrEsc(to)}">`, "</a>");
            if (!counted) stats.internalLinks++;
          } else if (href && /^(https?|mailto|ftp|tel):/i.test(href)) {
            wrap(`<a href="${attrEsc(href)}">`, "</a>");
            if (!counted) stats.links++;
          }
        }
        if (f.annot) wrap(`<span data-annotation="" data-color="${f.annot}">`, "</span>");
        if (f.b) wrap("<strong>", "</strong>");
        if (f.i) wrap("<em>", "</em>");
        if (f.u) wrap("<u>", "</u>");
        if (f.s) wrap("<s>", "</s>");
        if (f.sup) wrap("<sup>", "</sup>");
        else if (f.sub) wrap("<sub>", "</sub>");
        html += open + escapeXmlText(run) + close;
      }
      run = "";
    };
    for (let k = a0; k < a1; k++) {
      const a = inl[k];
      if (a.k === "c") {
        const key = fmtKey(a.f);
        if (runKey !== key) {
          flush();
          if (runFmt?.field && runFmt.field !== a.f.field) noteFor(runFmt.field);
          runFmt = a.f;
          runKey = key;
        }
        const ch = a.ch === "\t" ? " " : a.ch;
        run += ch;
        text += ch;
        continue;
      }
      flush();
      if (a.k === "br") {
        html += "<br>";
        text += " ";
      } else if (a.k === "note") {
        html += `<sup data-note="${attrEsc(a.text)}"></sup>`;
      } else if (a.k === "anchor") {
        noteFor(a.field);
      } else if (a.k === "img") {
        if (a.src) {
          html += `<img src="${a.src}">`;
          stats.images++;
        } else stats.unsupportedImages++;
      }
    }
    flush();
    noteFor(runFmt?.field);
    texts.push(text.replace(/\s+/g, " ").trim());
    return html;
  };
  // Word's \footnote and Scrivener's inline notes; linked footnotes are counted as they are written.
  stats.footnotes = atoms.filter((a) => a.k === "note").length;

  const alignAttr = (p: ParaProps) => (p.align ? ` style="text-align: ${p.align}"` : "");
  const out: string[] = [];
  // Lists: a stack of open lists, each with its <li> still open.
  const lists: { level: number; ls: number; tag: string }[] = [];
  const closeLists = (above = -1) => {
    while (lists.length && lists[lists.length - 1].level > above) out.push(`</li></${lists.pop()!.tag}>`);
  };
  let quote = false;
  let table: string[][][] | null = null;
  let row: string[][] = [];
  let cell: string[] = [];
  const closeTable = () => {
    if (!table) return;
    if (cell.length) row.push(cell);
    if (row.length) table.push(row);
    out.push(`<table><tbody>${table.map((r) => `<tr>${r.map((c) => `<td>${c.join("") || "<p></p>"}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    table = null;
    row = [];
    cell = [];
  };

  for (const it of items) {
    if ("row" in it) {
      if (table) {
        if (cell.length) row.push(cell);
        if (row.length) table.push(row);
        row = [];
        cell = [];
      }
      continue;
    }
    const inner = renderInline(it.inl);
    if (it.p.intbl || it.cell) {
      closeLists();
      if (quote) out.push("</blockquote>");
      quote = false;
      table ??= [];
      cell.push(`<p${alignAttr(it.p)}>${inner}</p>`);
      if (it.cell) {
        row.push(cell);
        cell = [];
      }
      continue;
    }
    closeTable();
    if (it.p.ls > 0) {
      if (quote) out.push("</blockquote>");
      quote = false;
      const level = it.p.ilvl;
      closeLists(level);
      const top = lists[lists.length - 1];
      if (top && top.level === level && top.ls === it.p.ls) out.push("</li>");
      else {
        if (top && top.level === level) closeLists(level - 1);
        const { tag, open } = listTag(it.marker);
        out.push(open);
        lists.push({ level, ls: it.p.ls, tag });
      }
      out.push(`<li><p${alignAttr(it.p)}>${inner}</p>`);
      continue;
    }
    closeLists();
    if (!!it.quote !== quote) {
      out.push(quote ? "</blockquote>" : "<blockquote>");
      quote = !!it.quote;
    }
    if (it.heading) out.push(`<h${it.heading}${alignAttr(it.p)}>${inner}</h${it.heading}>`);
    else out.push(`<p${alignAttr(it.p)}>${inner}</p>`);
  }
  closeTable();
  closeLists();
  if (quote) out.push("</blockquote>");

  // No empty paragraphs at the start or the end.
  while (out[0] === "<p></p>") out.shift();
  while (out[out.length - 1] === "<p></p>") out.pop();
  return { html: out.join(""), text: texts.filter(Boolean).join("\n\n"), stats };
}
