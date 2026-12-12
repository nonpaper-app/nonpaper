import type { FontId } from "../export/layout";
import type { PaperStock, Platform } from "./spec";

/**
 * The cover as the writer designs it. Saved in project.json (settings.cover); the picture is a real
 * image file in media/cover/, like storyboard photos. In memory `art.src` is a data URL.
 */
export interface CoverDesign {
  art?: {
    src: string;
    /** "upload": the writer's own picture; "ai": made by an image model, to be declared as AI-generated. */
    source: "upload" | "ai";
    /** The model that made it. */
    by?: string;
    /** The description the writer gave the model. */
    prompt?: string;
  };
  /** How the picture sits on the front: across the whole front, in a band at the top, or not at all. */
  artFit: "full" | "band" | "none";
  background: string;
  ink: string;
  font: FontId;
  titlePosition: "top" | "middle" | "bottom";
  subtitle: string;
  /** The back-cover text: written by the writer, never by the AI. */
  blurb: string;
  platform: Platform;
  paper: PaperStock;
  /** IngramSpark's spine width in mm, copied from its calculator. */
  ingramSpine?: number;
  /** Spine text top to bottom (English, most American books) or bottom to top (many Italian books). */
  spineDirection?: "down" | "up";
  /** Draw the ISBN barcode on the back, for printers that do not add their own (IngramSpark, Lulu). */
  drawBarcode?: boolean;
}

export const coverDefault: CoverDesign = {
  artFit: "full",
  background: "#1f2a33",
  ink: "#f4efe6",
  font: "garamond",
  titlePosition: "top",
  subtitle: "",
  blurb: "",
  platform: "kdp",
  paper: "cream",
};

/** A few colour pairs that read well; the writer can also type any colour. */
export const swatches: [string, string][] = [
  ["#1f2a33", "#f4efe6"],
  ["#f4efe6", "#1d1d1b"],
  ["#7a2e22", "#f6ead8"],
  ["#2f4a3a", "#efe8d6"],
  ["#e9d9b8", "#2a2522"],
  ["#111111", "#d9b25f"],
];
