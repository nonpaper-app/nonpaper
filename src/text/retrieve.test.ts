// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { passagesOf, rankPassages, terms } from "./retrieve";

const docs = {
  one: "<h1>Capitolo uno</h1><p>Marta trovò la chiave sotto il vaso.</p><p>   </p><blockquote><p>Una citazione.</p></blockquote>",
  two: "<ul><li>Il faro si accese.</li><li>La chiave del faro era perduta.</li></ul><p>Pioveva sulla città.</p>",
};

describe("passagesOf", () => {
  it("splits docs into non-empty block paragraphs in the order of ids", () => {
    expect(passagesOf(docs, ["two", "missing", "one"])).toEqual([
      { docId: "two", paragraph: 0, text: "Il faro si accese." },
      { docId: "two", paragraph: 1, text: "La chiave del faro era perduta." },
      { docId: "two", paragraph: 2, text: "Pioveva sulla città." },
      { docId: "one", paragraph: 0, text: "Capitolo uno" },
      { docId: "one", paragraph: 1, text: "Marta trovò la chiave sotto il vaso." },
      { docId: "one", paragraph: 2, text: "Una citazione." },
    ]);
  });
});

describe("rankPassages", () => {
  const passages = passagesOf(docs, ["one", "two"]);

  it("folds accents, drops stopwords and stems", () => {
    expect(terms("Perché la città è così?", "it")).toEqual(["citt"]);
    expect(terms("Il faro", "it")).toEqual(["far"]); // not the folded "farò"
  });

  it("ranks by BM25, positive scores only", () => {
    const ranked = rankPassages(passages, "Dove era la chiave del faro?", "it");
    expect(ranked.map((p) => p.text)).toEqual([
      "La chiave del faro era perduta.",
      "Il faro si accese.",
      "Marta trovò la chiave sotto il vaso.",
    ]);
    expect(ranked.every((p) => p.score > 0)).toBe(true);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
  });

  it("matches without accents and inflections, and respects the limit", () => {
    expect(rankPassages(passages, "citta", "it").map((p) => p.docId)).toEqual(["two"]);
    expect(rankPassages(passages, "chiavi", "it", 1)).toHaveLength(1);
  });

  it("breaks ties by document order", () => {
    const same = passagesOf({ d: "<p>lighthouse</p><p>lighthouse</p>" }, ["d"]);
    expect(rankPassages(same, "lighthouses", "en").map((p) => p.paragraph)).toEqual([0, 1]);
  });

  it("returns nothing for a question made of stopwords", () => {
    expect(rankPassages(passages, "che cosa è?", "it")).toEqual([]);
  });
});
