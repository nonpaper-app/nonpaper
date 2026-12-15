import { describe, expect, it } from "vitest";
import { checkHouse, houseFile, readHouse, type HouseStyle } from "./houseStyle";

/** The text with every proposal accepted. */
const fixed = (text: string, style: Partial<HouseStyle>) =>
  checkHouse(text, { name: "", rules: [], ...style }).reduceRight((t, f) => (f.replacement === undefined ? t : t.slice(0, f.start) + f.replacement + t.slice(f.end)), text);

describe("house style", () => {
  it("turns quotation marks into the publication's", () => {
    expect(fixed('Ha detto: "Vengo domani", poi “forse”.', { quotes: "«»" })).toBe("Ha detto: «Vengo domani», poi «forse».");
    expect(fixed("«Vengo» disse l'«amico».", { quotes: '""' })).toBe("\"Vengo\" disse l'\"amico\".");
    expect(checkHouse("«Già giusto»", { name: "", quotes: "«»", rules: [] })).toEqual([]);
  });
  it("fixes Italian accents and leaves right words alone", () => {
    expect(fixed("E' vero perchè nè lui nè io, un pò e qual'è la citta'.", { accents: true })).toBe("È vero perché né lui né io, un po' e qual è la città.");
    const good = "È vero perché né lui né io, un po' più giù; caffè, cioè, il Po è un fiume.";
    expect(fixed(good, { accents: true })).toBe(good);
  });
  it("drops the euphonic d before another vowel", () => {
    expect(fixed("Ed io ed Elena ad Ancona ad esempio ad Udine", { euphonicD: true })).toBe("E io ed Elena ad Ancona ad esempio a Udine");
  });
  it("writes dashes, ellipses and spaces one way", () => {
    expect(fixed("Uno — due - tre... e ben-essere, 1915–18", { dash: "–", ellipsis: "…" })).toBe("Uno – due – tre… e ben-essere, 1915–18");
    expect(fixed("Uno  due , tre .", { spaces: true })).toBe("Uno due, tre.");
  });
  it("applies the publication's own words, whole and with their capitals", () => {
    const rules = [
      { id: "1", find: "e-mail", replace: "mail" },
      { id: "2", find: "presidente", replace: "Presidente", matchCase: true },
      { id: "3", find: "location", replace: "", note: "Scrivi luogo" },
    ];
    expect(fixed("E-mail al presidente, e-mailing alla vicepresidente", { rules })).toBe("Mail al Presidente, e-mailing alla vicepresidente");
    expect(checkHouse("Una location.", { name: "", rules })).toEqual([{ start: 4, end: 12, reason: "avoid", note: "Scrivi luogo" }]);
  });
  it("lets the publication's rule win where two meet", () => {
    expect(fixed("Il «Corriere»", { quotes: '""', rules: [{ id: "1", find: "«Corriere»", replace: "Corriere" }] })).toBe("Il Corriere");
  });
  it("goes to a file and back, and refuses others", () => {
    const s: HouseStyle = { name: "Il Giornale", quotes: "«»", maxChars: 4000, rules: [{ id: "rule-1", find: "ok", replace: "va bene" }] };
    expect(readHouse(houseFile(s))).toMatchObject(s);
    expect(readHouse("{}")).toBeNull();
    expect(readHouse("no")).toBeNull();
  });
});
