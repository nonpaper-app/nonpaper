import { PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } from "pdf-lib";
import { zlibSync } from "fflate";
import { ean13Modules, isbnDigits, isbnLabel } from "./ean13";
import { fontFiles } from "../export/pdf";
import { fontNames, type FontId } from "../export/layout";
import type { CoverDesign } from "./design";
import { ebookCover, type CoverGeometry, type Rect } from "./spec";

/**
 * Draws the cover. One routine for the ebook front (1,600 × 2,560 px, JPEG) and for the print spread
 * (back, spine, front with bleed, rendered at 300 dpi and placed in a PDF of the exact size).
 * Title, subtitle, author and back text are the writer's words, set in the book's own typefaces.
 */

export interface CoverText {
  title: string;
  author: string;
  /** The print ISBN, when valid: drawn as a barcode if the design asks for it. */
  isbn?: string;
}

const DPI = 300;
const PX_PER_MM = DPI / 25.4;

const loaded = new Map<FontId, Promise<void>>();
/** The cover fonts under their own names, so the canvas never falls back to a system font. */
export function loadCoverFonts(font: FontId) {
  if (!loaded.has(font)) {
    const family = `Cover ${fontNames[font]}`;
    const [regular, italic] = fontFiles[font];
    loaded.set(
      font,
      Promise.all(
        [
          new FontFace(family, `url(${regular})`, { style: "normal", weight: "400" }),
          new FontFace(family, `url(${italic})`, { style: "italic", weight: "400" }),
        ].map(async (f) => document.fonts.add(await f.load())),
      ).then(() => undefined),
    );
  }
  return loaded.get(font)!;
}
const family = (font: FontId) => `"Cover ${fontNames[font]}", serif`;

export async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Fills a rectangle with the picture, cropping what does not fit, never stretching it. */
function drawCovering(ctx: CanvasRenderingContext2D, img: HTMLImageElement, r: Rect) {
  const s = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
  const w = r.width / s;
  const h = r.height / s;
  ctx.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, r.x, r.y, r.width, r.height);
}

export function wrapWords(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > max) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

const hexAlpha = (hex: string, a: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(0,0,0,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** The front cover inside `trim`; `bleed` is the same area grown by the bleed on the outer sides. */
function drawFront(ctx: CanvasRenderingContext2D, d: CoverDesign, t: CoverText, img: HTMLImageElement | null, trim: Rect, bleed: Rect) {
  const { width: W, height: H } = trim;
  const m = W * 0.09;
  ctx.fillStyle = d.background;
  ctx.fillRect(bleed.x, bleed.y, bleed.width, bleed.height);

  const art = img && d.artFit !== "none" ? img : null;
  let textTop = trim.y + m;
  let textBottom = trim.y + H - m;
  let position = d.titlePosition;
  if (art && d.artFit === "band") {
    const bandBottom = trim.y + H * 0.6;
    drawCovering(ctx, art, { x: bleed.x, y: bleed.y, width: bleed.width, height: bandBottom - bleed.y });
    textTop = bandBottom + m * 0.8;
    position = "top";
  } else if (art) {
    drawCovering(ctx, art, bleed);
    // A veil of the background colour under the words, so they stay readable on any picture.
    const veil = (y0: number, y1: number) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, hexAlpha(d.background, 0.82));
      g.addColorStop(1, hexAlpha(d.background, 0));
      ctx.fillStyle = g;
      ctx.fillRect(bleed.x, Math.min(y0, y1), bleed.width, Math.abs(y1 - y0));
    };
    if (position === "top") veil(bleed.y, trim.y + H * 0.45);
    if (position === "bottom") veil(bleed.y + bleed.height, trim.y + H * 0.55);
    if (position === "middle") {
      ctx.fillStyle = hexAlpha(d.background, 0.55);
      ctx.fillRect(bleed.x, trim.y + H * 0.33, bleed.width, H * 0.34);
    }
    veil(bleed.y + bleed.height, trim.y + H * (position === "bottom" ? 0.55 : 0.82));
  }

  ctx.fillStyle = d.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const cx = trim.x + W / 2;
  const maxW = W - 2 * m;

  // The title: as large as fits in at most three lines.
  let size = W * 0.13;
  let lines: string[] = [];
  for (let i = 0; i < 30; i++) {
    ctx.font = `400 ${size}px ${family(d.font)}`;
    lines = wrapWords(ctx, t.title, maxW);
    if (lines.length <= 3 && lines.every((l) => ctx.measureText(l).width <= maxW)) break;
    size *= 0.92;
  }
  // Balanced lines: the narrowest width that keeps the same number of lines ("Il guardiano / del faro", not "Il guardiano del / faro").
  let width = maxW;
  while (width > maxW * 0.4 && wrapWords(ctx, t.title, width * 0.97).length === lines.length) width *= 0.97;
  lines = wrapWords(ctx, t.title, width);
  const lead = size * 1.08;
  const subSize = size * 0.36;
  const sub = d.subtitle.trim();
  const block = lines.length * lead + (sub ? subSize * 1.9 : 0);
  const authorSize = W * 0.052;

  let y =
    position === "top" ? textTop + size * 0.85 : position === "middle" ? trim.y + (H - block) / 2 + size * 0.85 : textBottom - authorSize * 2.4 - block + size * 0.85;
  for (const l of lines) {
    ctx.fillText(l, cx, y);
    y += lead;
  }
  if (sub) {
    ctx.font = `italic 400 ${subSize}px ${family(d.font)}`;
    ctx.fillText(sub, cx, y - lead + size * 0.25 + subSize * 1.6, maxW);
  }
  if (t.author.trim()) {
    ctx.font = `400 ${authorSize}px ${family(d.font)}`;
    ctx.letterSpacing = `${authorSize * 0.08}px`;
    const ay = position === "bottom" ? trim.y + m + authorSize : textBottom;
    ctx.fillText(t.author.trim().toUpperCase(), cx, ay, maxW);
    ctx.letterSpacing = "0px";
  }
}

/** The ebook cover: the front alone, at KDP's ideal size. */
export async function ebookCoverBlob(d: CoverDesign, t: CoverText): Promise<Blob> {
  await loadCoverFonts(d.font);
  const img = d.art ? await loadImage(d.art.src) : null;
  const canvas = document.createElement("canvas");
  canvas.width = ebookCover.width;
  canvas.height = ebookCover.height;
  const ctx = canvas.getContext("2d")!;
  const r = { x: 0, y: 0, width: canvas.width, height: canvas.height };
  drawFront(ctx, d, t, img, r, r);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/jpeg", 0.92));
}

/** The full print spread on a canvas, `scale` pixels per millimetre (300 dpi by default). */
export async function drawSpread(d: CoverDesign, t: CoverText, g: CoverGeometry, scale = PX_PER_MM): Promise<HTMLCanvasElement> {
  await loadCoverFonts(d.font);
  const img = d.art ? await loadImage(d.art.src) : null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(g.width * scale);
  canvas.height = Math.round(g.height * scale);
  const ctx = canvas.getContext("2d")!;
  // Geometry is measured from the bottom left, the canvas from the top left.
  const px = (r: Rect): Rect => ({ x: r.x * scale, y: (g.height - r.y - r.height) * scale, width: r.width * scale, height: r.height * scale });
  const b = g.bleed * scale;

  ctx.fillStyle = d.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const front = px(g.front);
  drawFront(ctx, d, t, img, front, { x: front.x, y: 0, width: front.width + b, height: canvas.height });

  // Spine: title and author running top to bottom (English and most American books), or bottom to top
  // (many Italian, French and German books).
  const spine = px(g.spineRect);
  ctx.fillStyle = d.background;
  ctx.fillRect(spine.x, 0, spine.width, canvas.height);
  if (g.spineText) {
    ctx.save();
    if (d.spineDirection === "up") {
      ctx.translate(spine.x + spine.width / 2, spine.y + spine.height);
      ctx.rotate(-Math.PI / 2);
    } else {
      ctx.translate(spine.x + spine.width / 2, spine.y);
      ctx.rotate(Math.PI / 2);
    }
    ctx.fillStyle = d.ink;
    ctx.textBaseline = "middle";
    const size = Math.min(spine.width * 0.42, spine.height * 0.05);
    const pad = spine.height * 0.06;
    ctx.font = `400 ${size}px ${family(d.font)}`;
    ctx.textAlign = "left";
    ctx.fillText(t.title, pad, 0, spine.height * 0.6);
    ctx.font = `400 ${size * 0.8}px ${family(d.font)}`;
    ctx.textAlign = "right";
    ctx.fillText(t.author, spine.height - pad, 0, spine.height * 0.3);
    ctx.restore();
  }

  // Back: the writer's text, kept clear of the barcode area, which stays white as printers ask.
  const back = px(g.back);
  const code = px(g.barcode);
  const m = back.width * 0.1;
  ctx.fillStyle = d.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // 11.5 pt, like the back of a printed book, whatever the trim size.
  const size = 11.5 * 0.3528 * scale;
  ctx.font = `400 ${size}px ${family(d.font)}`;
  let y = back.y + m + size;
  for (const line of wrapWords(ctx, d.blurb, back.width - 2 * m)) {
    if (y > code.y - size) break;
    if (line) ctx.fillText(line, back.x + m, y);
    y += size * (line ? 1.45 : 0.9);
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(code.x, code.y, code.width, code.height);
  if (d.drawBarcode && t.isbn) drawBarcode(ctx, t.isbn, code, scale);
  return canvas;
}

/**
 * The ISBN barcode in the white area: EAN-13 at 100% magnification (37.29 mm wide with its quiet zones,
 * bars 22.85 mm tall), the ISBN above it in readable digits and the 13 digits below. Pure black on white.
 */
function drawBarcode(ctx: CanvasRenderingContext2D, isbn: string, box: Rect, scale: number) {
  const digits = isbnDigits(isbn);
  const modules = ean13Modules(digits);
  const x = 0.33 * scale; // one module, 0.33 mm
  const quiet = 11 * x;
  const width = 95 * x + quiet + 7 * x;
  const bars = 22.85 * scale;
  const font = 2.75 * scale;
  const left = box.x + (box.width - width) / 2 + quiet;
  const top = box.y + (box.height - (bars + font * 2.2)) / 2 + font * 1.2;
  ctx.fillStyle = "#000000";
  ctx.font = `400 ${font}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(isbnLabel(isbn), left + 47.5 * x, top - font * 0.35);
  for (let i = 0; i < 95; i++) {
    if (modules[i] !== "1") continue;
    // Guard bars run 5 modules longer, under the digits.
    const guard = i < 3 || (i >= 45 && i < 50) || i >= 92;
    ctx.fillRect(left + i * x, top, x, bars - (guard ? 0 : 5 * x));
  }
  const base = top + bars - 5 * x + font * 0.95;
  ctx.textAlign = "right";
  ctx.fillText(digits[0], left - 2 * x, base);
  ctx.textAlign = "center";
  ctx.fillText(digits.slice(1, 7), left + 24 * x, base);
  ctx.fillText(digits.slice(7), left + 71 * x, base);
}

/**
 * RGB to CMYK for print: grey component replacement (black from the darkest channel), then total ink
 * kept at or under `limit` (IngramSpark asks for 240%). Without an ICC transform the colours are close,
 * not exact: a printed proof shows the real ones.
 */
export function rgbToCmyk(rgba: Uint8ClampedArray, limit = 2.4): Uint8Array {
  const out = new Uint8Array((rgba.length / 4) * 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 4) {
    const r = rgba[i] / 255, g = rgba[i + 1] / 255, b = rgba[i + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    let c = 0, m = 0, y = 0;
    if (k < 1) {
      c = (1 - r - k) / (1 - k);
      m = (1 - g - k) / (1 - k);
      y = (1 - b - k) / (1 - k);
    }
    const cmy = c + m + y;
    if (cmy + k > limit && cmy > 0) {
      const f = Math.max(0, limit - k) / cmy;
      c *= f; m *= f; y *= f;
    }
    out[j] = Math.round(c * 255);
    out[j + 1] = Math.round(m * 255);
    out[j + 2] = Math.round(y * 255);
    out[j + 3] = Math.round(k * 255);
  }
  return out;
}

/**
 * The print cover as a PDF of the spread's exact size, with trim and bleed boxes set.
 * `cmyk`: PDF/X-1a:2003 for IngramSpark and other offset printers: one CMYK image, no transparency,
 * PDF 1.4, output intent for U.S. Web Coated (SWOP), the registered condition "CGATS TR 001".
 */
export async function printCoverPdf(d: CoverDesign, t: CoverText, g: CoverGeometry, opts: { cmyk?: boolean } = {}): Promise<Uint8Array> {
  if (opts.cmyk) return printCoverPdfX(d, t, g);
  const canvas = await drawSpread(d, t, g);
  const jpeg = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/jpeg", 0.95));
  const doc = await PDFDocument.create();
  doc.setTitle(t.title);
  if (t.author) doc.setAuthor(t.author);
  doc.setCreator("Nonpaper");
  const pt = 72 / 25.4;
  const page = doc.addPage([g.width * pt, g.height * pt]);
  const image = await doc.embedJpg(await jpeg.arrayBuffer());
  page.drawImage(image, { x: 0, y: 0, width: g.width * pt, height: g.height * pt });
  page.setBleedBox(0, 0, g.width * pt, g.height * pt);
  page.setTrimBox(g.bleed * pt, g.bleed * pt, (g.width - 2 * g.bleed) * pt, (g.height - 2 * g.bleed) * pt);
  return doc.save();
}

/** How sharp the picture will print on the front, in dots per inch: under 300 it may look soft. */
export function printDpi(img: { naturalWidth: number; naturalHeight: number }, g: CoverGeometry, fit: CoverDesign["artFit"]): number {
  const w = (g.front.width + g.bleed) / 25.4;
  const h = (fit === "band" ? g.front.height * 0.6 + g.bleed : g.height) / 25.4;
  return Math.round(Math.min(img.naturalWidth / w, img.naturalHeight / h));
}

async function printCoverPdfX(d: CoverDesign, t: CoverText, g: CoverGeometry): Promise<Uint8Array> {
  const canvas = await drawSpread(d, t, g);
  const rgba = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
  const doc = await PDFDocument.create({ updateMetadata: false });
  const ctx = doc.context;
  const now = new Date();
  doc.setTitle(t.title);
  if (t.author) doc.setAuthor(t.author);
  doc.setCreator("Nonpaper");
  doc.setProducer("Nonpaper");
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  const info = ctx.lookup(ctx.trailerInfo.Info) as import("pdf-lib").PDFDict;
  info.set(PDFName.of("GTS_PDFXVersion"), PDFString.of("PDF/X-1:2003"));
  info.set(PDFName.of("GTS_PDFXConformance"), PDFString.of("PDF/X-1a:2003"));
  info.set(PDFName.of("Trapped"), PDFName.of("False"));
  doc.catalog.set(
    PDFName.of("OutputIntents"),
    ctx.obj([
      ctx.obj({
        Type: "OutputIntent",
        S: "GTS_PDFX",
        OutputConditionIdentifier: PDFString.of("CGATS TR 001"),
        OutputCondition: PDFString.of("U.S. Web Coated (SWOP) v2"),
        RegistryName: PDFString.of("http://www.color.org"),
        Info: PDFString.of("U.S. Web Coated (SWOP) v2"),
      }),
    ]),
  );
  const id = PDFHexString.of([...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""));
  ctx.trailerInfo.ID = ctx.obj([id, id]);

  const image = ctx.stream(zlibSync(rgbToCmyk(rgba), { level: 6 }), {
    Type: "XObject",
    Subtype: "Image",
    Width: PDFNumber.of(canvas.width),
    Height: PDFNumber.of(canvas.height),
    ColorSpace: "DeviceCMYK",
    BitsPerComponent: PDFNumber.of(8),
    Filter: "FlateDecode",
  });
  const ref = ctx.register(image);
  const pt = 72 / 25.4;
  const w = g.width * pt, h = g.height * pt;
  const page = doc.addPage([w, h]);
  const name = page.node.newXObject("Cover", ref);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, h, 0, 0), drawObject(name), popGraphicsState());
  page.setBleedBox(0, 0, w, h);
  page.setTrimBox(g.bleed * pt, g.bleed * pt, (g.width - 2 * g.bleed) * pt, (g.height - 2 * g.bleed) * pt);
  const bytes = await doc.save({ useObjectStreams: false });
  // pdf-lib always writes a 1.7 header; PDF/X-1a:2003 is PDF 1.4. Same length, so no offset moves.
  bytes.set(new TextEncoder().encode("%PDF-1.4"), 0);
  return bytes;
}
