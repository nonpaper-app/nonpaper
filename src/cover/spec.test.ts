import { describe, expect, it } from "vitest";
import { coverGeometry, evenPages, spineWidth } from "./spec";

const sixByNine = { width: 6 * 25.4, height: 9 * 25.4 };

describe("cover geometry", () => {
  it("follows KDP's formula: 300 pages of white paper in 6 × 9 in", () => {
    const g = coverGeometry({ platform: "kdp", trim: sixByNine, pages: 300, paper: "white" });
    expect(g.spine).toBeCloseTo(300 * 0.002252 * 25.4, 3);
    expect(g.width).toBeCloseTo(2 * 3.175 + 2 * 152.4 + g.spine, 3);
    expect(g.height).toBeCloseTo(9 * 25.4 + 2 * 3.175, 3);
    expect(g.front.x).toBeCloseTo(3.175 + 152.4 + g.spine, 3);
    expect(g.spineText).toBe(true);
  });

  it("uses Lulu's formula and its spine text threshold", () => {
    expect(spineWidth("lulu", 300, "white")).toBeCloseTo((300 / 444 + 0.06) * 25.4, 3);
    expect(coverGeometry({ platform: "lulu", trim: sixByNine, pages: 80, paper: "white" }).spineText).toBe(false);
  });

  it("takes IngramSpark's spine from its calculator, and rounds pages up to even", () => {
    expect(spineWidth("ingram", 200, "cream", 12.3)).toBe(12.3);
    expect(evenPages(201)).toBe(202);
    expect(coverGeometry({ platform: "kdp", trim: sixByNine, pages: 60, paper: "cream" }).spineText).toBe(false);
  });

  it("keeps the barcode area inside the back cover, lower right", () => {
    const g = coverGeometry({ platform: "kdp", trim: sixByNine, pages: 300, paper: "white" });
    expect(g.barcode.x + g.barcode.width).toBeLessThanOrEqual(g.back.x + g.back.width - 6.35 + 1e-9);
    expect(g.barcode.y).toBeCloseTo(g.back.y + 6.35, 6);
  });
});
