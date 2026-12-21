/**
 * Print cover geometry for the platforms writers use, from their own documentation (checked 12 December 2026):
 * - KDP: https://kdp.amazon.com/en_US/help/topic/G201953020 (size, spine), G5HDYGP4BXLX4RUW (barcode)
 * - IngramSpark: File Creation Guide 8.24.26 (they publish no paper thickness: the spine comes from their calculator)
 * - Lulu: Book Creation Guide (spine = pages / 444 + 0.06 in)
 * Every figure is in millimetres. A full cover is one spread: bleed, back, spine, front, bleed.
 */

export type Platform = "kdp" | "ingram" | "lulu";
export type PaperStock = "white" | "cream" | "color";

const IN = 25.4;

export interface PlatformSpec {
  bleed: number;
  /** Below this many pages the spine is too thin for text. */
  spineTextMinPages: number;
  /** The area the barcode needs on the back cover, kept free of text. */
  barcode: { width: number; height: number; margin: number };
  /** Inner margin from the spine folds where text must not go. */
  spineSafety: (spine: number) => number;
}

export const platforms: Record<Platform, PlatformSpec> = {
  kdp: {
    bleed: 0.125 * IN,
    // KDP: 79 pages for text on the spine (80 in its own Cover Creator).
    spineTextMinPages: 79,
    barcode: { width: 2 * IN, height: 1.2 * IN, margin: 0.25 * IN },
    spineSafety: () => 0.0625 * IN,
  },
  ingram: {
    bleed: 0.125 * IN,
    spineTextMinPages: 48,
    barcode: { width: 1.75 * IN, height: 1 * IN, margin: 0.25 * IN },
    spineSafety: (spine) => (spine >= 0.35 * IN ? 0.0625 : 0.03125) * IN,
  },
  lulu: {
    bleed: 0.125 * IN,
    // Lulu: no spine text at 80 pages or fewer.
    spineTextMinPages: 81,
    // Lulu does not state a size in the guide: we keep KDP's, the larger one.
    barcode: { width: 2 * IN, height: 1.2 * IN, margin: 0.25 * IN },
    spineSafety: () => 0.0625 * IN,
  },
};

/** KDP's paper thickness per page, in inches. */
const kdpCaliper: Record<PaperStock, number> = { white: 0.002252, cream: 0.0025, color: 0.002347 };

/** Printers count sheets in pairs: an odd page count is rounded up. */
export const evenPages = (pages: number) => Math.max(2, Math.ceil(pages / 2) * 2);

export const validIngramSpine = (width?: number): width is number => width !== undefined && Number.isFinite(width) && width > 0;

/**
 * Spine width in millimetres. IngramSpark publishes no per-page thickness: the writer copies the
 * width from IngramSpark's spine calculator (`ingramSpine`); without it, KDP's figure is a placeholder.
 */
export function spineWidth(platform: Platform, pages: number, paper: PaperStock, ingramSpine?: number): number {
  const n = evenPages(pages);
  if (platform === "lulu") return (n / 444 + 0.06) * IN;
  if (platform === "ingram" && validIngramSpine(ingramSpine)) return ingramSpine;
  return n * kdpCaliper[paper] * IN;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CoverGeometry {
  /** The whole spread with bleed. */
  width: number;
  height: number;
  bleed: number;
  spine: number;
  /** Panels measured from the bottom-left corner of the spread (as in PDF), trim edges, no bleed. */
  back: Rect;
  spineRect: Rect;
  front: Rect;
  barcode: Rect;
  spineText: boolean;
}

export function coverGeometry(o: { platform: Platform; trim: { width: number; height: number }; pages: number; paper: PaperStock; ingramSpine?: number }): CoverGeometry {
  const p = platforms[o.platform];
  const spine = spineWidth(o.platform, o.pages, o.paper, o.ingramSpine);
  const { width: w, height: h } = o.trim;
  const b = p.bleed;
  const back = { x: b, y: b, width: w, height: h };
  const spineRect = { x: b + w, y: b, width: spine, height: h };
  const front = { x: b + w + spine, y: b, width: w, height: h };
  // Lower right of the back cover, away from the spine and the trim.
  const barcode = {
    x: back.x + back.width - p.barcode.margin - p.barcode.width,
    y: back.y + p.barcode.margin,
    width: p.barcode.width,
    height: p.barcode.height,
  };
  return {
    width: 2 * b + 2 * w + spine,
    height: 2 * b + h,
    bleed: b,
    spine,
    back,
    spineRect,
    front,
    barcode,
    spineText: evenPages(o.pages) >= p.spineTextMinPages,
  };
}

/** KDP's ideal ebook cover: 1,600 × 2,560 pixels, height 1.6 times the width, JPEG. */
export const ebookCover = { width: 1600, height: 2560 };

/** Pixels needed for print at 300 dpi. */
export const pixelsFor = (mm: number, dpi = 300) => Math.round((mm / IN) * dpi);
