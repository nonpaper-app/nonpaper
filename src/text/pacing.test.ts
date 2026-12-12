import { describe, expect, it } from "vitest";
import { sceneStats } from "./pacing";

describe("sceneStats", () => {
  it("returns zeros for empty text", () => {
    expect(sceneStats("")).toEqual({ words: 0, sentences: 0, avgSentence: 0, dialogueShare: 0, longestSentence: 0 });
    expect(sceneStats("  \n ").words).toBe(0);
  });

  it("counts words and sentences", () => {
    const s = sceneStats("Piove. Il cielo è grigio e basso! Chi viene?");
    expect(s.words).toBe(9);
    expect(s.sentences).toBe(3);
    expect(s.avgSentence).toBe(3);
    expect(s.longestSentence).toBe(6);
  });

  it("does not split on abbreviations or initials", () => {
    expect(sceneStats("Il Sig. Rossi arrivò. Mr. Smith and Dr. Who left.").sentences).toBe(2);
    expect(sceneStats("J. K. Rowling wrote it.").sentences).toBe(1);
  });

  it("splits after closing quotes and ellipses", () => {
    expect(sceneStats("«Vieni qui.» Lei non rispose… Poi andò.").sentences).toBe(3);
  });

  it("measures dialogue in quotes and dash lines", () => {
    const s = sceneStats("Lui disse: «Vieni qui subito».\n— Non posso, — rispose lei.");
    // 9 words in total, 7 in dialogue: "Vieni qui subito" (3) + the dash line (4).
    expect(s.words).toBe(9);
    expect(s.dialogueShare).toBeCloseTo(7 / 9);
    expect(sceneStats('He said "go home" twice.').dialogueShare).toBeCloseTo(2 / 5);
    expect(sceneStats("“Yes,” she said.").dialogueShare).toBeCloseTo(1 / 3);
  });

  it("keeps elisions as one word", () => {
    expect(sceneStats("L'altro non c'era.").words).toBe(3);
  });
});
