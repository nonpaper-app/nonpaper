import { FOLDED_STOPWORDS, foldAccents, type Lang } from "../text/repetitions";

export interface WordCount {
  word: string;
  count: number;
}

/** How often each word is used, the commonest first. `common` keeps articles, prepositions and the like too. */
export function wordFrequency(texts: string[], lang: Lang, common = false): { total: number; different: number; words: WordCount[] } {
  const counts = new Map<string, number>();
  let total = 0;
  for (const text of texts)
    // An elided article ("l'alba") is a word of its own; an apostrophe inside an English one ("don't") is not.
    for (const m of text.toLocaleLowerCase(lang).replace(/’/g, "'").matchAll(lang === "it" ? /\p{L}+/gu : /\p{L}+(?:'\p{L}+)*/gu)) {
      total++;
      counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
    }
  const stop = FOLDED_STOPWORDS[lang];
  const words = [...counts]
    .filter(([w]) => common || (w.length > 1 && !stop.has(foldAccents(w))))
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, lang));
  return { total, different: counts.size, words };
}
