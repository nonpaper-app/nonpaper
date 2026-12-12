/**
 * Spelling without AI: Hunspell (the engine of LibreOffice and Firefox) compiled to WebAssembly,
 * with LibreOffice's dictionaries (Italian GPL-3.0, English MIT/BSD). Runs on the computer, offline,
 * for everyone, whether or not an AI model is set up. Like every check it only marks: the writer decides.
 */

export interface Speller {
  spell(word: string): boolean;
  suggest(word: string): string[];
}

export interface Misspelling {
  word: string;
  start: number;
  end: number;
  suggestions: string[];
}

/** Words, with the apostrophes that belong to them: «dell'alba», «un'altro», «po'». */
const WORD = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*['’]?/gu;

export function* words(text: string): Generator<{ word: string; start: number; end: number }> {
  for (const m of text.matchAll(WORD)) yield { word: m[0], start: m.index!, end: m.index! + m[0].length };
}

/** Words never marked: the writer's dictionary, the project's names, acronyms and screenplay capitals. */
export function skip(word: string, ignore: Set<string>): boolean {
  if (word.length < 2) return true;
  if (ignore.has(word.toLowerCase())) return true;
  if (word === word.toUpperCase()) return true;
  // An elision before a name or an acronym: «all'ANAS», «dell'Ornella».
  const after = word.split(/['’]/).filter(Boolean).pop()!;
  if (after !== word && after.length > 1 && (ignore.has(after.toLowerCase()) || after === after.toUpperCase())) return true;
  return false;
}

/** The project's names (characters, places, titles) split into words, lower-cased, to leave alone. */
export function namesToIgnore(names: string[], dictionary: string[]): Set<string> {
  const out = new Set<string>();
  for (const n of [...names, ...dictionary]) for (const { word } of words(n)) out.add(word.toLowerCase());
  return out;
}

/**
 * The words the dictionary does not know, with what it proposes (best first).
 * The same unknown word is looked up once; suggestions are the slow part.
 */
export async function findMisspellings(text: string, speller: Speller, ignore: Set<string>, opts: { yieldEvery?: number } = {}): Promise<Misspelling[]> {
  const out: Misspelling[] = [];
  const known = new Map<string, string[] | null>();
  let looked = 0;
  for (const { word, start, end } of words(text)) {
    if (skip(word, ignore)) continue;
    // The dictionaries write the apostrophe straight; typographic ones are the same letter.
    const plain = word.replace(/’/g, "'");
    let verdict = known.get(plain);
    if (verdict === undefined) {
      verdict = speller.spell(plain) || (plain.endsWith("'") && speller.spell(plain.slice(0, -1))) ? null : speller.suggest(plain);
      known.set(plain, verdict);
      // Let the page breathe on long scenes.
      if (verdict && ++looked % (opts.yieldEvery ?? 8) === 0) await new Promise((r) => setTimeout(r));
    }
    if (verdict) {
      const curly = word.includes("’");
      out.push({ word, start, end, suggestions: curly ? verdict.map((s) => s.replace(/'/g, "’")) : verdict });
    }
  }
  return out;
}

/* ---------- Hunspell ---------- */

type Lang = "it" | "en";
const loaded = new Map<Lang, Promise<Speller>>();

export const spellingLanguage = (manuscript: string): Lang | null => (manuscript.startsWith("it") ? "it" : manuscript.startsWith("en") ? "en" : null);

/** The speller for a manuscript language, loaded once and only when first needed (about 2 MB). */
export function spellerFor(manuscript: string): Promise<Speller> | null {
  const lang = spellingLanguage(manuscript);
  if (!lang) return null;
  let p = loaded.get(lang);
  if (!p) {
    p = (async () => {
      const [{ loadModule }, files] = await Promise.all([
        import("hunspell-asm"),
        lang === "it"
          ? Promise.all([import("../../node_modules/dictionary-it/index.aff?url"), import("../../node_modules/dictionary-it/index.dic?url")])
          : Promise.all([import("../../node_modules/dictionary-en/index.aff?url"), import("../../node_modules/dictionary-en/index.dic?url")]),
      ]);
      const [aff, dic] = await Promise.all(files.map(async (f) => new Uint8Array(await (await fetch(f.default)).arrayBuffer())));
      const factory = await loadModule();
      return factory.create(factory.mountBuffer(aff, `${lang}.aff`), factory.mountBuffer(dic, `${lang}.dic`));
    })();
    p.catch(() => loaded.delete(lang));
    loaded.set(lang, p);
  }
  return p;
}
