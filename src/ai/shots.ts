import { ollamaGenerate } from "./ollama";
import { bust, figure, line, marksToStrokes, markKinds } from "../storyboard/sketch";
import { moves, shotSizes, type Move, type Shot, type ShotSize, type Stroke } from "../storyboard/types";

/**
 * Shot proposals for a screenplay scene: framing, camera move, duration and a rough sketch.
 * The AI never writes the shot's description: it points at a line of the script, which is copied as it is.
 * Every proposal is only a proposal: the writer keeps or discards it in the storyboard.
 */

export interface ShotsRequest {
  heading: string;
  /** The scene's lines as the storyboard lists them: action, or `WHO (aside): «dialogue»`. */
  lines: string[];
}

const MAX_SHOTS = 10;

export function shotsPrompt({ heading, lines }: ShotsRequest) {
  const script = lines.map((l, i) => `${i}: ${l}`).join("\n");
  return `You are a storyboard artist helping a screenwriter who cannot draw.
Propose the shots for this scene, in order, from ${Math.min(3, lines.length + 1)} to ${MAX_SHOTS} shots.

Scene heading: ${heading}
Script lines (number: text):
${script || "(no lines yet)"}

For each shot give:
- "size": one of ${shotSizes.join(", ")}
- "move": one of ${moves.join(", ")}
- "seconds": whole seconds on screen, 2 to 12
- "line": the number of the script line the shot shows, or -1 for none. Never write new text.
- "sketch": a rough drawing as a list of marks in a 160 x 90 frame (x right, y down):
  {"figure": [x, feetY, height]} a standing person; {"bust": [x, chinY, headHeight]} head and shoulders;
  {"line": [x1, y1, x2, y2, ...]} a polyline (horizon, walls, railing); {"rect": [x, y, w, h]};
  {"circle": [x, y, r]}; {"arrow": [x1, y1, x2, y2]} for movement.
  Scale people by the shot size: extremeLong figures 6-12 tall on a horizon; long 20-40; full about 70 with feet near y 85;
  american and medium use a figure taller than the frame or a bust with headHeight 25-35; closeUp a bust with headHeight 45-60;
  detail and extremeCloseUp draw the object large. Use 2 to 8 marks per shot.

Answer with JSON only: {"shots": [{"size": "...", "move": "...", "seconds": 4, "line": 0, "sketch": [...]}]}`;
}

/** The JSON schema handed to Ollama, so the model can only answer in this shape. */
export const shotsSchema = {
  type: "object",
  properties: {
    shots: {
      type: "array",
      items: {
        type: "object",
        properties: {
          size: { type: "string", enum: [...shotSizes] },
          move: { type: "string", enum: [...moves] },
          seconds: { type: "integer" },
          line: { type: "integer" },
          sketch: {
            type: "array",
            items: { type: "object", properties: Object.fromEntries(markKinds.map((k) => [k, { type: "array", items: { type: "number" } }])) },
          },
        },
        required: ["size", "move", "seconds", "line", "sketch"],
      },
    },
  },
  required: ["shots"],
} as const;

let seq = 0;
const proposalId = () => `shot-${Date.now()}-p${seq++}`;

/** Reads a model's answer into shots. Values outside the allowed ones fall back to plain defaults. */
export function parseShots(answer: string, lines: string[], by: string): Shot[] {
  let data: unknown;
  try {
    // Some models wrap JSON in a code fence or a sentence: take the outermost object.
    const start = answer.indexOf("{");
    const end = answer.lastIndexOf("}");
    data = JSON.parse(start >= 0 && end > start ? answer.slice(start, end + 1) : answer);
  } catch {
    throw new Error("The model did not answer with JSON.");
  }
  const list = (data as { shots?: unknown }).shots;
  if (!Array.isArray(list)) throw new Error("The model's answer has no shots.");
  return list.slice(0, MAX_SHOTS).flatMap((raw): Shot[] => {
    if (!raw || typeof raw !== "object") return [];
    const o = raw as Record<string, unknown>;
    const size = shotSizes.includes(o.size as ShotSize) ? (o.size as ShotSize) : "medium";
    const move = moves.includes(o.move as Move) ? (o.move as Move) : "static";
    const seconds = typeof o.seconds === "number" && Number.isFinite(o.seconds) ? Math.min(60, Math.max(1, Math.round(o.seconds))) : 3;
    const i = typeof o.line === "number" ? Math.round(o.line) : -1;
    return [{ id: proposalId(), size, move, seconds, text: lines[i] ?? "", strokes: marksToStrokes(o.sketch), by }];
  });
}

/**
 * Without a model: a plain, rule-based coverage of the scene (an establishing shot, then one shot per line,
 * alternating sides between speakers). It shows what the feature does; a local model does it with judgement.
 */
export function sampleShots({ heading, lines }: ShotsRequest): Shot[] {
  const outside = /^\s*(EXT|EST)\b/i.test(heading);
  const speakers: string[] = [];
  const speakerOf = (l: string) => /^([^:«(]+?)(?: \(|:)/.exec(l)?.[1]?.trim();
  for (const l of lines) {
    const who = l.includes("«") ? speakerOf(l) : undefined;
    if (who && !speakers.includes(who)) speakers.push(who);
  }
  const firstAction = lines.findIndex((l) => !l.includes("«"));
  const crowd = Math.max(1, Math.min(3, speakers.length));
  const establishing: Stroke[] = [line(0, 46, 160, 46), ...Array.from({ length: crowd }, (_, k) => figure(64 + k * 16, 66, 12)).flat()];
  const shots: Shot[] = [
    {
      id: proposalId(),
      size: outside ? "extremeLong" : "long",
      move: outside ? "pan" : "static",
      seconds: 4,
      text: lines[firstAction] ?? "",
      strokes: outside ? [...establishing, line(10, 30, 40, 26, 70, 31)] : [...establishing, line(20, 46, 20, 8), line(140, 46, 140, 8)],
      by: "sample",
    },
  ];
  let close = false;
  lines.forEach((l, i) => {
    if (shots.length >= MAX_SHOTS || i === firstAction) return;
    const words = l.split(/\s+/).length;
    const seconds = Math.min(8, Math.max(2, Math.round(2 + words / 3)));
    const who = l.includes("«") ? speakerOf(l) : undefined;
    if (who) {
      // Shot / reverse shot: each speaker keeps a side of the frame.
      const left = speakers.indexOf(who) % 2 === 0;
      const x = left ? 62 : 98;
      shots.push({
        id: proposalId(),
        size: close ? "closeUp" : "medium",
        move: "static",
        seconds,
        text: l,
        strokes: close ? bust(x, 72, 52) : bust(x, 66, 30),
        by: "sample",
      });
      close = !close;
    } else {
      shots.push({ id: proposalId(), size: "full", move: "static", seconds, text: l, strokes: [line(0, 84, 160, 84), ...figure(80, 84, 70)], by: "sample" });
    }
  });
  return shots;
}

export interface ShotsOptions {
  ollamaUrl: string;
  /** The local model assigned to storyboards; without it, the built-in example is used. */
  model?: string;
  signal?: AbortSignal;
}

export async function proposeShots(req: ShotsRequest, { ollamaUrl, model, signal }: ShotsOptions) {
  if (!model) return { shots: sampleShots(req), by: "sample" as const };
  const answer = await ollamaGenerate(ollamaUrl, model, shotsPrompt(req), signal, { format: shotsSchema, temperature: 0.4 });
  return { shots: parseShots(answer, req.lines, `ollama:${model}`), by: model };
}
