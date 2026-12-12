import { describe, expect, it } from "vitest";
import { anchorPages, letters, sceneNumbers, type ScriptLock } from "./production";

const lock: ScriptLock = { date: "2026-12-12", paper: "a4", scenes: ["a", "b", "c", "d"], pages: [{ label: "1", pids: ["p1", "p2"] }, { label: "2", pids: ["p3"] }, { label: "3", pids: ["p4", "p5"] }] };

describe("production drafts", () => {
  it("letters go A…Z, then AA", () => {
    expect([0, 1, 25, 26, 27].map(letters)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });

  it("keeps locked scene numbers, letters new scenes and marks cut ones as omitted", () => {
    expect(sceneNumbers(["new0", "a", "b", "x", "y", "d"], lock)).toEqual([
      { id: "new0", label: "A1" },
      { id: "a", label: "1" },
      { id: "b", label: "2" },
      { id: "x", label: "2A" },
      { id: "y", label: "2B" },
      { omitted: true, label: "3" },
      { id: "d", label: "4" },
    ]);
    expect(sceneNumbers(["a", "b"])).toEqual([{ id: "a", label: "1" }, { id: "b", label: "2" }]);
  });

  it("anchors paragraphs to their locked page; new text follows what comes before it", () => {
    expect(anchorPages(["p1", "new", "p3", "new2", "p5", "p2"], lock)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});
