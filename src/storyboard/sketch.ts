import type { Stroke } from "./types";

/**
 * A tiny drawing language for rough storyboard sketches, in the 160×90 frame.
 * The AI answers with these marks, not with pixels: they become ordinary pencil strokes,
 * which the writer can draw over, undo or clear like their own.
 */
export type Mark =
  | { figure: [x: number, feetY: number, height: number] }
  | { bust: [x: number, chinY: number, headHeight: number] }
  | { line: number[] }
  | { rect: [x: number, y: number, w: number, h: number] }
  | { circle: [x: number, y: number, r: number] }
  | { arrow: [x1: number, y1: number, x2: number, y2: number] };

export const markKinds = ["figure", "bust", "line", "rect", "circle", "arrow"] as const;

/** A polyline from flat coordinates: x1, y1, x2, y2… */
export const line = (...pts: number[]): Stroke => {
  const out: Stroke = [];
  for (let i = 0; i + 1 < pts.length; i += 2) out.push([pts[i], pts[i + 1]]);
  return out;
};

/** A standing stick figure, feet at (x, y), `h` tall. */
export const figure = (x: number, y: number, h: number): Stroke[] => [
  line(x, y - h * 0.82, x + h * 0.08, y - h * 0.9, x, y - h, x - h * 0.08, y - h * 0.9, x, y - h * 0.82),
  line(x, y - h * 0.82, x, y - h * 0.4),
  line(x - h * 0.18, y - h * 0.65, x, y - h * 0.72, x + h * 0.18, y - h * 0.6),
  line(x - h * 0.12, y, x, y - h * 0.4, x + h * 0.12, y),
];

/** Head and shoulders, for medium shots and close-ups: chin at (x, y), the head `h` tall. */
export const bust = (x: number, y: number, h: number): Stroke[] => {
  const w = h * 0.38;
  return [
    line(x, y - h, x + w, y - h * 0.85, x + w * 1.1, y - h * 0.5, x + w * 0.8, y - h * 0.12, x, y, x - w * 0.8, y - h * 0.12, x - w * 1.1, y - h * 0.5, x - w, y - h * 0.85, x, y - h),
    line(x - w * 0.6, y + h * 0.05, x - w * 0.5, y + h * 0.3),
    line(x + w * 0.6, y + h * 0.05, x + w * 0.5, y + h * 0.3),
    line(x - w * 3, y + h * 0.9, x - w * 2, y + h * 0.4, x - w * 0.5, y + h * 0.3, x + w * 0.5, y + h * 0.3, x + w * 2, y + h * 0.4, x + w * 3, y + h * 0.9),
  ];
};

const circle = (x: number, y: number, r: number): Stroke =>
  Array.from({ length: 17 }, (_, i) => [x + r * Math.cos((i / 16) * 2 * Math.PI), y + r * Math.sin((i / 16) * 2 * Math.PI)] as [number, number]);

const arrow = (x1: number, y1: number, x2: number, y2: number): Stroke[] => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const head = (da: number): [number, number] => [x2 - 5 * Math.cos(a + da), y2 - 5 * Math.sin(a + da)];
  return [line(x1, y1, x2, y2), [head(0.45), [x2, y2], head(-0.45)]];
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const nums = (v: unknown, n: number) => {
  if (!Array.isArray(v) || v.length < n) return null;
  const out = v.slice(0, n).map(num);
  return out.every((x) => x !== null) ? (out as number[]) : null;
};

/** Points are kept a little beyond the frame (a figure may be cut by the edge) and rounded like hand strokes. */
const settle = (s: Stroke): Stroke =>
  s.map(([x, y]) => [Math.round(Math.min(200, Math.max(-40, x)) * 10) / 10, Math.round(Math.min(130, Math.max(-40, y)) * 10) / 10]);

/** Marks to pencil strokes. Anything malformed is skipped: a model's answer is never trusted as it is. */
export function marksToStrokes(marks: unknown): Stroke[] {
  if (!Array.isArray(marks)) return [];
  const out: Stroke[] = [];
  for (const m of marks.slice(0, 60)) {
    if (!m || typeof m !== "object") continue;
    const o = m as Record<string, unknown>;
    let v: number[] | null;
    if ((v = nums(o.figure, 3))) out.push(...figure(v[0], v[1], Math.max(4, v[2])));
    else if ((v = nums(o.bust, 3))) out.push(...bust(v[0], v[1], Math.max(4, v[2])));
    else if ((v = nums(o.rect, 4))) out.push(line(v[0], v[1], v[0] + v[2], v[1], v[0] + v[2], v[1] + v[3], v[0], v[1] + v[3], v[0], v[1]));
    else if ((v = nums(o.circle, 3))) out.push(circle(v[0], v[1], Math.max(0.5, v[2])));
    else if ((v = nums(o.arrow, 4))) out.push(...arrow(v[0], v[1], v[2], v[3]));
    else if (Array.isArray(o.line)) {
      const pts = (o.line as unknown[]).slice(0, 40).map(num);
      if (pts.length >= 4 && pts.every((p) => p !== null)) out.push(line(...(pts as number[])));
    }
  }
  return out.map(settle);
}
