/**
 * The timeline: plotlines are rows, scenes are cards.
 * A scene says when it happens in the story (`when` on the binder node) and which plotlines it belongs to
 * (`plotlines`); the timeline itself only stores the plotlines and the "what if" branches.
 */

export type PlotColor = "red" | "blue" | "green" | "amber" | "violet" | "teal";
export const plotColors: PlotColor[] = ["red", "blue", "amber", "green", "violet", "teal"];
export const plotHex: Record<PlotColor, string> = {
  red: "#c2453a",
  blue: "#3b63c4",
  green: "#3f8a5a",
  amber: "#c48a1c",
  violet: "#7b55c7",
  teal: "#2f8c8c",
};

export interface Plotline {
  id: string;
  name: string;
  color: PlotColor;
}

/** A hypothetical scene on a branch: only what the writer plans, never text. */
export interface WhatIfCard {
  id: string;
  title: string;
  synopsis: string;
}

/** "What if…?": another way the story could go, starting after one scene. It never touches the manuscript until adopted. */
export interface WhatIf {
  id: string;
  question: string;
  /** The scene the branch starts from. */
  from: string;
  cards: WhatIfCard[];
  archived?: boolean;
  /** Adopted: its cards became scenes in the manuscript. */
  adopted?: boolean;
}

export interface Timeline {
  plotlines: Plotline[];
  whatIfs: WhatIf[];
}

export const emptyTimeline = (): Timeline => ({ plotlines: [], whatIfs: [] });

/** `when` is "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM", in story time. */
export function parseWhen(when?: string): Date | null {
  const m = when?.match(/^(-?\d{1,4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const d = new Date(2000, Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
  d.setFullYear(Number(m[1]));
  return d;
}

export const hasTime = (when?: string) => !!when && when.includes("T");
