import { describe, expect, it } from "vitest";
import { findRepetitions, isAdverb, stem, STOPWORDS } from "./repetitions";

describe("findRepetitions", () => {
  it("reports an echo at the later occurrence with the earlier start", () => {
    const text = "La finestra era aperta. Dalla finestra entrava il vento.";
    const found = findRepetitions(text, "it");
    expect(found).toEqual([
      { start: text.lastIndexOf("finestra"), end: text.lastIndexOf("finestra") + 8, word: "finestra", kind: "echo", first: text.indexOf("finestra") },
    ]);
  });

  it("matches inflected forms through the light stem", () => {
    const found = findRepetitions("Una casa bianca, poi altre case.", "it");
    expect(found.map((f) => f.word)).toEqual(["case"]);
    expect(findRepetitions("One house, then two houses.", "en").map((f) => f.word)).toEqual(["houses"]);
  });

  it("ignores stopwords, short words, distant repeats and mid-sentence names", () => {
    expect(findRepetitions("Era stato detto. Era stato fatto.", "it")).toEqual([]);
    expect(findRepetitions("Then Marco smiled and Marco left.", "en")).toEqual([]);
    expect(findRepetitions("window a b c d window", "en", { window: 3 })).toEqual([]);
    expect(findRepetitions("window a b window", "en", { window: 3 })).toHaveLength(1);
  });

  it("flags adverbs in both languages, minus the exceptions", () => {
    const it_ = findRepetitions("Parlò lentamente, con la mente altrove, clemente.", "it");
    expect(it_.map((f) => [f.word, f.kind])).toEqual([["lentamente", "adverb"]]);
    const en = findRepetitions("She quietly left early, the only lovely friend, slowly.", "en");
    expect(en.map((f) => f.word)).toEqual(["quietly", "slowly"]);
    expect(isAdverb("Italy", "en")).toBe(false);
  });

  it("finds tics as whole words, case-insensitive, and lets them win over other kinds", () => {
    const text = "Insomma, davvero. Era davvero tardi, insomma. Davverissimo.";
    const found = findRepetitions(text, "it", { tics: ["davvero", "INSOMMA"] });
    expect(found.map((f) => [f.word, f.kind])).toEqual([
      ["Insomma", "tic"],
      ["davvero", "tic"],
      ["davvero", "tic"],
      ["insomma", "tic"],
    ]);
  });

  it("matches multi-word tics across any whitespace", () => {
    const found = findRepetitions("A un tratto,\nlei rise. A  un tratto pianse.", "it", { tics: ["a un tratto"] });
    expect(found.map((f) => f.kind)).toEqual(["tic", "tic"]);
  });

  it("returns sorted, non-overlapping results", () => {
    const text = "Lentamente camminava, lentamente parlava, camminava ancora.";
    const found = findRepetitions(text, "it");
    for (let i = 1; i < found.length; i++) expect(found[i].start).toBeGreaterThanOrEqual(found[i - 1].end);
    expect(found.find((f) => f.word === "lentamente")?.kind).toBe("echo");
  });

  it("exposes stems and stopwords", () => {
    expect(stem("amiche", "it")).toBe(stem("amica", "it"));
    expect(stem("stories", "en")).toBe("story");
    expect(stem("glass", "en")).toBe("glass");
    expect(STOPWORDS.it.has("perché")).toBe(true);
    expect(STOPWORDS.en.has("said")).toBe(true);
  });
});
