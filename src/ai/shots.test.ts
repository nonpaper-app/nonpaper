import { afterEach, describe, expect, it, vi } from "vitest";
import { parseShots, proposeShots, sampleShots, shotsPrompt } from "./shots";
import { marksToStrokes } from "../storyboard/sketch";

const lines = [
  "La bora spazza il molo all'alba.",
  "BRUNO (senza voltarsi): «Oggi no. E neanche domani.»",
  "CATERINA: «Perché?»",
  "BRUNO: «Stanotte la Lanterna si è spenta.»",
];
const req = { heading: "EST. MOLO AUDACE - ALBA", lines };

afterEach(() => vi.unstubAllGlobals());

describe("shot proposals", () => {
  it("copy the script line a shot points at, and never take text from the model", () => {
    const answer = JSON.stringify({
      shots: [
        { size: "closeUp", move: "dolly", seconds: 4, line: 1, text: "Invented words", sketch: [{ bust: [80, 70, 50] }] },
        { size: "long", move: "pan", seconds: 5, line: -1, sketch: [] },
        { size: "medium", move: "static", seconds: 3, line: 99, sketch: [] },
      ],
    });
    const shots = parseShots(answer, lines, "ollama:test");
    expect(shots.map((s) => s.text)).toEqual([lines[1], "", ""]);
    expect(shots[0]).toMatchObject({ size: "closeUp", move: "dolly", seconds: 4, by: "ollama:test" });
    expect(shots[0].strokes.length).toBeGreaterThan(0);
  });

  it("fall back to plain values when the model goes off the list", () => {
    const [s] = parseShots('Here you are: {"shots":[{"size":"wide","move":"spin","seconds":900,"line":0,"sketch":"none"}]}', lines, "x");
    expect(s).toMatchObject({ size: "medium", move: "static", seconds: 60, text: lines[0], strokes: [] });
    expect(() => parseShots("no json at all", lines, "x")).toThrow();
    expect(() => parseShots('{"nothing":1}', lines, "x")).toThrow();
  });

  it("turn sketch marks into strokes, skipping malformed ones and keeping points near the frame", () => {
    const strokes = marksToStrokes([
      { figure: [80, 85, 70] },
      { line: [0, 40, 160, 40] },
      { rect: [10, 10, 20, 10] },
      { circle: [80, 45, 10] },
      { arrow: [20, 80, 60, 80] },
      { line: [1, "two"] },
      { unknown: [1, 2, 3] },
      null,
      { line: [0, 0, 5000, -5000] },
    ]);
    expect(strokes).toHaveLength(4 + 1 + 1 + 1 + 2 + 1);
    for (const s of strokes) for (const [x, y] of s) {
      expect(x).toBeGreaterThanOrEqual(-40);
      expect(x).toBeLessThanOrEqual(200);
      expect(y).toBeGreaterThanOrEqual(-40);
      expect(y).toBeLessThanOrEqual(130);
    }
  });

  it("without a model, cover the scene with an establishing shot and one shot per line", () => {
    const shots = sampleShots(req);
    expect(shots[0]).toMatchObject({ size: "extremeLong", move: "pan", text: lines[0], by: "sample" });
    expect(shots.slice(1).map((s) => s.text)).toEqual(lines.slice(1));
    // Shot / reverse shot: Bruno and Caterina on opposite sides of the frame.
    const centre = (i: number) => shots[i].strokes[0][0][0];
    expect(Math.sign(centre(1) - 80)).not.toBe(Math.sign(centre(2) - 80));
    expect(Math.sign(centre(1) - 80)).toBe(Math.sign(centre(3) - 80));
    expect(sampleShots({ heading: "INT. CASA - NOTTE", lines: [] })).toHaveLength(1);
  });

  it("ask Ollama for the shots with the JSON schema, and list the script lines in the prompt", async () => {
    const fetch = vi.fn(async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      expect(body.model).toBe("gemma4:12b");
      expect(body.format.properties.shots).toBeTruthy();
      expect(body.prompt).toContain(`1: ${lines[1]}`);
      return new Response(JSON.stringify({ response: JSON.stringify({ shots: [{ size: "full", move: "static", seconds: 3, line: 0, sketch: [] }] }) }));
    });
    vi.stubGlobal("fetch", fetch);
    const { shots, by } = await proposeShots(req, { ollamaUrl: "http://localhost:11434/", model: "gemma4:12b" });
    expect(fetch).toHaveBeenCalledWith("http://localhost:11434/api/generate", expect.anything());
    expect(by).toBe("gemma4:12b");
    expect(shots).toHaveLength(1);
    expect(shots[0].text).toBe(lines[0]);
  });

  it("use the built-in example when no model is assigned", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { by, shots } = await proposeShots(req, { ollamaUrl: "http://localhost:11434" });
    expect(by).toBe("sample");
    expect(shots.length).toBeGreaterThan(1);
    expect(fetch).not.toHaveBeenCalled();
    expect(shotsPrompt(req)).toContain("Never write new text");
  });
});
