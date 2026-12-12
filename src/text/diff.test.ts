import { describe, expect, it } from "vitest";
import { diffStats, diffWords, type Part } from "./diff";

const join = (parts: Part[], side: "a" | "b") =>
  parts.filter((p) => p.op === "same" || p.op === (side === "a" ? "del" : "add")).map((p) => p.text).join("");

function check(a: string, b: string): Part[] {
  const parts = diffWords(a, b);
  expect(join(parts, "a")).toBe(a);
  expect(join(parts, "b")).toBe(b);
  for (let i = 1; i < parts.length; i++) expect(parts[i].op === parts[i - 1].op).toBe(false);
  return parts;
}

describe("diffWords", () => {
  it("returns a single same part for equal texts", () => {
    expect(check("Era una notte buia.", "Era una notte buia.")).toEqual([{ op: "same", text: "Era una notte buia." }]);
  });

  it("finds a replaced word", () => {
    expect(check("Era una notte buia.", "Era una notte tempestosa.")).toEqual([
      { op: "same", text: "Era una notte " },
      { op: "del", text: "buia" },
      { op: "add", text: "tempestosa" },
      { op: "same", text: "." },
    ]);
  });

  it("handles insertions, deletions and empty sides", () => {
    check("", "Nuovo testo.");
    check("Vecchio testo.", "");
    check("", "");
    const parts = check("uno due tre quattro", "uno tre quattro cinque");
    expect(diffStats(parts)).toEqual({ added: 1, removed: 1 });
  });

  it("keeps accented words and punctuation intact", () => {
    const parts = check("Perché è così? «Sì», disse.", "Perché era così! «No», disse lei.");
    expect(diffStats(parts)).toEqual({ added: 3, removed: 2 });
  });

  it("is fast on ~10k tokens per side", () => {
    const words = Array.from({ length: 5000 }, (_, i) => `parola${i % 97}x${i}`);
    const a = words.join(" ");
    const changed = words.map((w, i) => (i % 50 === 0 ? `nuova${i}` : w));
    changed.splice(2500, 0, "inserita");
    const b = changed.join(" ");
    const t = performance.now();
    const parts = check(a, b);
    expect(performance.now() - t).toBeLessThan(1000);
    expect(diffStats(parts)).toEqual({ added: 101, removed: 100 });
  });

  it("falls back to one del + one add for a total rewrite", () => {
    const a = Array.from({ length: 6000 }, (_, i) => `a${i}`).join(" ");
    const b = Array.from({ length: 6000 }, (_, i) => `b${i}`).join(" ");
    const t = performance.now();
    const parts = check(a, b);
    expect(performance.now() - t).toBeLessThan(1000);
    expect(parts.map((p) => p.op)).toEqual(["del", "add"]);
  });
});
