/** A storyboard is a strip of shots for one scene. Frames are 16:9, drawn in a 160×90 space. */

export const shotSizes = [
  "extremeLong",
  "long",
  "full",
  "american",
  "medium",
  "closeUp",
  "extremeCloseUp",
  "detail",
  "overShoulder",
  "pov",
] as const;
export type ShotSize = (typeof shotSizes)[number];

export const moves = ["static", "pan", "tilt", "dolly", "zoom", "handheld", "crane"] as const;
export type Move = (typeof moves)[number];

/** A pencil stroke: points as [x, y] in the 160×90 frame. */
export type Stroke = [number, number][];

export interface Shot {
  id: string;
  size: ShotSize;
  move: Move;
  /** Seconds on screen, for the animatic. */
  seconds: number;
  text: string;
  strokes: Stroke[];
  /** A photo instead of (or under) the sketch. */
  photo?: string;
  /** Who proposed the shot, when it came from the AI ("ollama:<model>", or "sample" for the built-in example): kept for transparency. */
  by?: string;
}

export const newShot = (): Shot => ({ id: `shot-${Date.now()}-${Math.round(Math.random() * 1e4)}`, size: "medium", move: "static", seconds: 3, text: "", strokes: [] });

export const strokePath = (s: Stroke) =>
  s.length === 1 ? `M${s[0][0]} ${s[0][1]}h0.01` : `M${s.map(([x, y]) => `${x} ${y}`).join("L")}`;
