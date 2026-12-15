import { gunzipSync, strFromU8 } from "fflate";

/**
 * Synonyms, offline: public/thesaurus/*.bin (sources and licences beside them, made by scripts/thesaurus.mjs).
 * Read the first time the writer looks a word up.
 */
export type ThesaurusLang = "it" | "en";
export type Thesaurus = Map<string, string>;

const loaded: Partial<Record<ThesaurusLang, Promise<Thesaurus>>> = {};

export const parseThesaurus = (text: string): Thesaurus =>
  new Map(text.split("\n").map((l) => { const at = l.indexOf("|"); return [l.slice(0, at), l.slice(at + 1)] as const; }));

export function loadThesaurus(lang: ThesaurusLang): Promise<Thesaurus> {
  return (loaded[lang] ??= fetch(`${import.meta.env.BASE_URL}thesaurus/${lang}.bin`)
    .then(async (r) => {
      if (!r.ok) throw new Error(`thesaurus ${r.status}`);
      return parseThesaurus(strFromU8(gunzipSync(new Uint8Array(await r.arrayBuffer()))));
    })
    .catch((e) => {
      delete loaded[lang]; // the next search tries again
      throw e;
    }));
}

/** Base forms an inflected word may come from, the likeliest first: enough for plurals and the commonest verb endings. */
export function baseForms(word: string, lang: ThesaurusLang): string[] {
  const w = word.toLowerCase().replace(/’/g, "'").replace(/^\p{L}{1,5}'(?=\p{L})/u, "");
  const out = [w];
  const swap = (end: RegExp, ...to: string[]) => end.test(w) && to.forEach((t) => out.push(w.replace(end, t)));
  if (lang === "it") {
    swap(/chi$/, "co", "ca");
    swap(/ghi$/, "go", "ga");
    swap(/che$/, "ca");
    swap(/ghe$/, "ga");
    swap(/ci$/, "co");
    swap(/i$/, "o", "e", "io", "a");
    swap(/e$/, "a", "o");
    swap(/a$/, "o");
    swap(/(ando|ato|ata|ati|ate|ava|avano|avo|ò|arono|erà|eranno)$/, "are");
    swap(/(endo|uto|uta|uti|ute|eva|evano|evo|é|erono)$/, "ere");
    swap(/(endo|ito|ita|iti|ite|iva|ivano|ivo|ì|irono|irà|iranno)$/, "ire");
  } else {
    swap(/ies$/, "y");
    swap(/es$/, "");
    swap(/s$/, "");
    swap(/ied$/, "y");
    swap(/(\w)\1(ed|ing)$/, "$1");
    swap(/ed$/, "", "e");
    swap(/ing$/, "", "e");
    swap(/ly$/, "");
  }
  return [...new Set(out)];
}

export interface Synonyms {
  /** The form found, which may be the base of the word asked for. */
  word: string;
  /** One list for each meaning. */
  groups: string[][];
}

export function lookUp(book: Thesaurus, word: string, lang: ThesaurusLang): Synonyms[] {
  return baseForms(word.trim(), lang).flatMap((w) => {
    const line = book.get(w);
    return line ? [{ word: w, groups: line.split(";").map((g) => g.split(",")) }] : [];
  });
}

/** The synonym with the capitals of the word it replaces. */
export function likeCase(word: string, like: string): string {
  if (like.length > 1 && like === like.toUpperCase() && like !== like.toLowerCase()) return word.toUpperCase();
  return /^\p{Lu}/u.test(like) ? word[0].toUpperCase() + word.slice(1) : word;
}
