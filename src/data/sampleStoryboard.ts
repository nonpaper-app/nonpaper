import type { Shot, Stroke } from "../storyboard/types";

/** A rough sketch of the first scene of the sample, drawn with a few pencil lines. */
const line = (...pts: number[]): Stroke => {
  const out: Stroke = [];
  for (let i = 0; i < pts.length; i += 2) out.push([pts[i], pts[i + 1]]);
  return out;
};
const figure = (x: number, y: number, h: number): Stroke[] => [
  line(x, y - h * 0.82, x + h * 0.08, y - h * 0.9, x, y - h, x - h * 0.08, y - h * 0.9, x, y - h * 0.82),
  line(x, y - h * 0.82, x, y - h * 0.4),
  line(x - h * 0.18, y - h * 0.65, x, y - h * 0.72, x + h * 0.18, y - h * 0.6),
  line(x - h * 0.12, y, x, y - h * 0.4, x + h * 0.12, y),
];

export const sampleStoryboards: Record<string, Shot[]> = {
  "sp-molo": [
    {
      id: "shot-1",
      size: "extremeLong",
      move: "pan",
      seconds: 5,
      text: "La bora spazza il molo all'alba. Caterina avanza tenendosi alla ringhiera.",
      strokes: [
        line(0, 40, 160, 40),
        line(30, 90, 74, 40),
        line(130, 90, 86, 40),
        line(48, 70, 112, 70),
        line(10, 30, 40, 26, 70, 31),
        line(95, 22, 130, 18, 150, 24),
        ...figure(70, 72, 14),
        ...figure(88, 48, 7),
      ],
    },
    {
      id: "shot-2",
      size: "american",
      move: "static",
      seconds: 4,
      text: "BRUNO (senza voltarsi): «Oggi no. E neanche domani.»",
      strokes: [line(0, 62, 160, 62), line(100, 90, 100, 30, 104, 30, 104, 90), ...figure(70, 100, 78), line(76, 30, 92, 26)],
    },
    {
      id: "shot-3",
      size: "closeUp",
      move: "dolly",
      seconds: 4,
      text: "Una raffica. Caterina si aggrappa alla ringhiera.",
      strokes: [
        line(80, 12, 98, 18, 104, 40, 98, 62, 80, 70, 62, 62, 56, 40, 62, 18, 80, 12),
        line(68, 36, 76, 36),
        line(86, 36, 94, 36),
        line(74, 54, 86, 53),
        line(56, 70, 40, 90),
        line(104, 70, 120, 90),
        line(10, 20, 40, 24),
        line(14, 30, 46, 33),
        line(120, 22, 150, 18),
      ],
    },
    {
      id: "shot-4",
      size: "medium",
      move: "static",
      seconds: 5,
      text: "BRUNO: «Stanotte la Lanterna si è spenta. Undici minuti.»",
      strokes: [...figure(80, 120, 100), line(118, 70, 132, 66)],
    },
  ],
};
