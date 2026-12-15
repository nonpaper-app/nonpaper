import { readFileSync } from "node:fs";
import { gunzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { dictionaryUrl } from "./dictionary";
import { wordFrequency } from "./frequency";
import { familyNames, givenNames, makeNames, origins, periodOf, periods } from "./names";
import { clock, leftOf } from "./sessionTimer";
import { baseForms, likeCase, lookUp, parseThesaurus } from "./thesaurus";

const book = (l: string) => parseThesaurus(strFromU8(gunzipSync(new Uint8Array(readFileSync(`public/thesaurus/${l}.bin`)))));

describe("thesaurus", () => {
  it("finds a word, and the base of an inflected one, in both languages", () => {
    const it_ = book("it");
    expect(lookUp(it_, "casa", "it")[0].groups.flat()).toContain("dimora");
    expect(lookUp(it_, "L'abitazione", "it")[0].word).toBe("abitazione");
    expect(lookUp(it_, "venti", "it").map((s) => s.word)).toContain("vento");
    expect(lookUp(book("en"), "houses", "en")[0].word).toBe("house");
    expect(lookUp(it_, "zzz", "it")).toEqual([]);
  });
  it("tries the plain word first and keeps the capitals of what it replaces", () => {
    expect(baseForms("Venti", "it")[0]).toBe("venti");
    expect([likeCase("dimora", "Casa"), likeCase("dimora", "CASA"), likeCase("dimora", "casa")]).toEqual(["Dimora", "DIMORA", "dimora"]);
  });
});

describe("word frequency", () => {
  it("counts words, leaving the common ones out unless asked", () => {
    const f = wordFrequency(["La bora, la bora e l'alba.", "Bora!"], "it");
    expect(f.words).toEqual([{ word: "bora", count: 3 }, { word: "alba", count: 1 }]);
    expect(f.total).toBe(8);
    expect(wordFrequency(["La bora e la"], "it", true).words[0]).toEqual({ word: "la", count: 2 });
    expect(wordFrequency(["don't don't"], "en", true).words).toEqual([{ word: "don't", count: 2 }]);
  });
});

describe("names", () => {
  it("has enough names for every origin and period, without doubles", () => {
    for (const o of origins) {
      const f = familyNames(o);
      expect(new Set(f).size, `${o} surnames`).toBe(f.length);
      expect(f.length).toBeGreaterThan(40);
      for (const p of periods)
        for (const g of ["f", "m"] as const) {
          const n = givenNames(o, g, p);
          expect(new Set(n).size, `${o} ${p} ${g}`).toBe(n.length);
          expect(n.length).toBeGreaterThan(30);
          expect(n.every((x) => /^\p{Lu}/u.test(x))).toBe(true);
        }
    }
  });
  it("respects the choice and leaves out names already taken", () => {
    const names = makeNames({ origin: "it", gender: "f", period: "old", starts: "c" }, 10);
    expect(names).toHaveLength(10);
    for (const n of names) expect(n.split(" ").some((x) => /^C/.test(x))).toBe(true);
    const all = makeNames({ origin: "it", period: "new" }, 5, [], () => 0);
    expect(makeNames({ origin: "it", period: "new" }, 5, all, () => 0)).toEqual([]);
    expect(makeNames({ origin: "it", period: "new", starts: "xq" })).toEqual([]);
    expect([1890, 1950, 2001].map(periodOf)).toEqual(["old", "mid", "new"]);
  });
});

it("builds dictionary addresses with the word escaped", () => {
  expect(dictionaryUrl("perché/..", "it", true)).toBe("dict://perch%C3%A9%2F..");
  expect(dictionaryUrl("wind", "en", false)).toBe("https://en.wiktionary.org/wiki/wind");
});

it("keeps what is left of a session while paused", () => {
  expect(leftOf({ minutes: 1, until: 5000, left: 60000, words: 0 }, 2000)).toBe(3000);
  expect(leftOf({ minutes: 1, until: null, left: 4000, words: 0 }, 999999)).toBe(4000);
  expect(leftOf({ minutes: 1, until: 5000, left: 0, words: 0 }, 9000)).toBe(0);
  expect([clock(90000), clock(400)]).toEqual(["1:30", "0:01"]);
});
