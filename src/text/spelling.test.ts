import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadModule } from "hunspell-asm";
import { findMisspellings, namesToIgnore, words, type Speller } from "./spelling";

const real = async (lang: "it" | "en"): Promise<Speller> => {
  const f = await loadModule();
  const base = `node_modules/dictionary-${lang}/index`;
  return f.create(f.mountBuffer(readFileSync(`${base}.aff`), `${lang}.aff`), f.mountBuffer(readFileSync(`${base}.dic`), `${lang}.dic`));
};

describe("spelling without AI", () => {
  it("keeps apostrophes with their words", () => {
    expect([...words("Dell'alba, un po' di bora: qual’è?")].map((w) => w.word)).toEqual(["Dell'alba", "un", "po'", "di", "bora", "qual’è"]);
  });

  it("finds Italian misspellings with Hunspell and LibreOffice's dictionary", async () => {
    const sp = await real("it");
    const text = "La bora arrivò prima dell'alba, come un'altro inquilino. Si chiese qual’è il senso, perchè il vaporettto non partiva. Un po' di vento, disse Katerina all'ANAS e dell'Ornella.";
    const found = await findMisspellings(text, sp, namesToIgnore(["Katerina Vidali", "Ornella"], []));
    expect(found.map((f) => f.word)).toEqual(["un'altro", "qual’è", "perchè", "vaporettto"]);
    expect(found.find((f) => f.word === "perchè")!.suggestions[0]).toBe("perché");
    expect(found.find((f) => f.word === "vaporettto")!.suggestions[0]).toBe("vaporetto");
    // The positions point at the word in the text.
    for (const f of found) expect(text.slice(f.start, f.end)).toBe(f.word);
  });

  it("respects the writer's dictionary, and checks English too", async () => {
    const it = await real("it");
    expect(await findMisspellings("Bruno disse: gnaro.", it, namesToIgnore([], ["gnaro"]))).toEqual([]);
    const en = await real("en");
    const found = await findMisspellings("The keeper didn't recieve the letter.", en, new Set());
    expect(found.map((f) => [f.word, f.suggestions[0]])).toEqual([["recieve", "receive"]]);
  });
});
