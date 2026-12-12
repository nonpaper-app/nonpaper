/**
 * Repetition finder for novel prose (Italian or English): word echoes, adverbs and the
 * writer's own pet words ("tics"). Pure functions, no DOM. Offsets are UTF-16 indices.
 */

export type Lang = "it" | "en";

export interface Finding {
  start: number;
  end: number;
  word: string;
  kind: "echo" | "adverb" | "tic";
  /** for echoes: the start of the earlier occurrence */
  first?: number;
}

/** Common Italian function words and very common verb forms (essere, avere, fare, dire, ...). */
const IT_STOPWORDS = [
  // articles, prepositions, conjunctions, pronouns
  "il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "di", "a", "da", "in", "con", "su", "per",
  "tra", "fra", "del", "dello", "della", "dei", "degli", "delle", "al", "allo", "alla", "ai", "agli",
  "alle", "dal", "dallo", "dalla", "dai", "dagli", "dalle", "nel", "nello", "nella", "nei", "negli",
  "nelle", "sul", "sullo", "sulla", "sui", "sugli", "sulle", "col", "coi", "e", "ed", "o", "od", "ma",
  "però", "anche", "come", "che", "chi", "cui", "non", "né", "se", "sé", "perché", "quando", "mentre",
  "dove", "quindi", "poi", "allora", "ancora", "già", "più", "meno", "molto", "molta", "molti", "molte",
  "poco", "poca", "pochi", "poche", "tanto", "tanta", "tanti", "tante", "troppo", "tutto", "tutta",
  "tutti", "tutte", "ogni", "qualche", "nulla", "niente", "nessuno", "nessuna", "altro", "altra",
  "altri", "altre", "stesso", "stessa", "stessi", "stesse", "questo", "questa", "questi", "queste",
  "quello", "quella", "quelli", "quelle", "quel", "quei", "quegli", "io", "tu", "lui", "lei", "noi",
  "voi", "loro", "egli", "ella", "esso", "essa", "essi", "esse", "mi", "ti", "ci", "vi", "si", "ne",
  "me", "te", "mio", "mia", "miei", "mie", "tuo", "tua", "tuoi", "tue", "suo", "sua", "suoi", "sue",
  "nostro", "nostra", "nostri", "nostre", "vostro", "vostra", "vostri", "vostre", "sempre", "mai",
  "solo", "così", "cosa", "proprio", "dopo", "prima", "sopra", "sotto", "dentro", "fuori", "verso",
  "senza", "contro", "oltre", "fino", "qui", "qua", "là", "lì", "ora", "adesso", "oggi", "ieri",
  "forse", "invece", "infatti", "comunque", "pure", "neanche", "nemmeno", "neppure", "dunque",
  "appena", "bene", "male", "sì", "no", "dello", "quale", "quali", "quanto", "quanta", "quanti",
  "quante", "tale", "tali", "ecco", "oppure", "sia", "almeno", "circa", "accanto", "intorno",
  // essere
  "essere", "sono", "sei", "è", "siamo", "siete", "ero", "eri", "era", "eravamo", "eravate", "erano",
  "fui", "fosti", "fu", "fummo", "foste", "furono", "sarò", "sarai", "sarà", "saremo", "sarete",
  "saranno", "sarei", "saresti", "sarebbe", "saremmo", "sareste", "sarebbero", "siano", "fossi",
  "fosse", "fossimo", "fossero", "stato", "stata", "stati", "state", "essendo",
  // avere
  "avere", "ho", "hai", "ha", "abbiamo", "avete", "hanno", "avevo", "avevi", "aveva", "avevamo",
  "avevate", "avevano", "ebbi", "avesti", "ebbe", "avemmo", "aveste", "ebbero", "avrò", "avrai",
  "avrà", "avremo", "avrete", "avranno", "avrei", "avresti", "avrebbe", "avremmo", "avreste",
  "avrebbero", "abbia", "abbiano", "avessi", "avesse", "avessimo", "avessero", "avuto", "avuta",
  "avuti", "avute", "avendo",
  // fare
  "fare", "faccio", "fai", "fa", "facciamo", "fate", "fanno", "facevo", "facevi", "faceva",
  "facevamo", "facevate", "facevano", "feci", "facesti", "fece", "facemmo", "faceste", "fecero",
  "farò", "farai", "farà", "faremo", "farete", "faranno", "farei", "faresti", "farebbe", "faccia",
  "facciano", "facessi", "facesse", "fatto", "fatta", "fatti", "fatte", "facendo",
  // dire
  "dire", "dico", "dici", "dice", "diciamo", "dite", "dicono", "dicevo", "dicevi", "diceva",
  "dicevamo", "dicevate", "dicevano", "dissi", "dicesti", "disse", "dicemmo", "diceste", "dissero",
  "dirò", "dirai", "dirà", "diremo", "direte", "diranno", "direi", "diresti", "direbbe", "dica",
  "dicano", "dicessi", "dicesse", "detto", "detta", "detti", "dette", "dicendo",
  // stare, potere, dovere, volere, andare (common auxiliaries)
  "stare", "sto", "stai", "sta", "stiamo", "stanno", "stava", "stavano", "stavo", "stette",
  "potere", "posso", "puoi", "può", "possiamo", "possono", "poteva", "potevano", "potevo", "potrebbe",
  "dovere", "devo", "devi", "deve", "dobbiamo", "devono", "doveva", "dovevano", "dovevo", "dovrebbe",
  "volere", "voglio", "vuoi", "vuole", "vogliamo", "vogliono", "voleva", "volevano", "volevo",
  "andare", "vado", "vai", "va", "andiamo", "vanno", "andava", "andavano", "andò",
];

/** Common English function words and very common verb forms (be, have, do, say, ...). */
const EN_STOPWORDS = [
  "a", "an", "the", "and", "or", "but", "nor", "so", "yet", "if", "then", "else", "than", "that",
  "this", "these", "those", "there", "here", "where", "when", "while", "what", "which", "who", "whom",
  "whose", "why", "how", "of", "to", "in", "on", "at", "by", "for", "with", "from", "into", "onto",
  "upon", "about", "above", "below", "under", "over", "after", "before", "between", "through",
  "during", "without", "within", "against", "toward", "towards", "around", "across", "along",
  "behind", "beyond", "off", "out", "up", "down", "again", "still", "just", "even", "also", "only",
  "very", "too", "much", "many", "more", "most", "less", "least", "some", "any", "each", "every",
  "all", "both", "few", "such", "other", "another", "same", "own", "not", "no", "never", "always",
  "now", "once", "ever", "back", "away", "i", "me", "my", "mine", "myself", "you", "your", "yours",
  "yourself", "he", "him", "his", "himself", "she", "her", "hers", "herself", "it", "its", "itself",
  "we", "us", "our", "ours", "ourselves", "they", "them", "their", "theirs", "themselves", "one",
  "something", "nothing", "anything", "everything", "someone", "anyone", "everyone", "because",
  "though", "although", "until", "unless", "whether", "like", "as", "perhaps", "maybe", "well",
  "yes", "oh", "don", "didn", "doesn", "isn", "wasn", "weren", "aren", "hasn", "haven", "hadn",
  "couldn", "wouldn", "shouldn", "won", "can", "cannot", "could", "would", "should", "shall", "will",
  "may", "might", "must", "ll", "ve", "re", "d", "s", "t", "m",
  // be, have, do, say, get, go
  "be", "am", "is", "are", "was", "were", "been", "being", "have", "has", "had", "having", "do",
  "does", "did", "done", "doing", "say", "says", "said", "saying", "get", "gets", "got", "getting",
  "gotten", "go", "goes", "went", "gone", "going", "make", "makes", "made", "making",
];

/** Stopword sets per language (lowercase, with accents). */
export const STOPWORDS: Record<Lang, ReadonlySet<string>> = {
  it: new Set(IT_STOPWORDS),
  en: new Set(EN_STOPWORDS),
};

/** Lowercase and strip combining marks (NFD), e.g. "Perché" -> "perche". */
export function foldAccents(word: string): string {
  return word.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().normalize("NFC");
}

/** Folded stopwords that would hide a content word ("farò" -> "faro", lighthouse; "sarà" -> "Sara"). */
const FOLD_COLLISIONS = new Set(["faro", "sara"]);

/** Stopword sets with accents folded, for callers that fold their tokens (e.g. search). */
export const FOLDED_STOPWORDS: Record<Lang, ReadonlySet<string>> = {
  it: new Set(IT_STOPWORDS.map(foldAccents).filter((w) => !FOLD_COLLISIONS.has(w))),
  en: new Set(EN_STOPWORDS.map(foldAccents)),
};

/**
 * A deliberately light, conservative stem of a lowercase word.
 * Italian: drops a final a/e/i/o (and the "h" of -che/-chi/-ghe/-ghi), so "amica",
 * "amiche", "amico" share a stem. English: drops a plural "s" ("-ies" -> "y").
 * Words shorter than 4 letters (5 in English) are left as they are.
 */
export function stem(word: string, lang: Lang): string {
  const w = word.toLowerCase();
  if (w.length < 4) return w;
  if (lang === "it") {
    if (/[cg]h[ei]$/u.test(w)) return w.slice(0, -2);
    if (/[aeio]$/u.test(w)) return w.slice(0, -1);
    return w;
  }
  if (w.length <= 4) return w;
  if (w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.endsWith("s") && !/(ss|us|is)$/u.test(w)) return w.slice(0, -1);
  return w;
}

const WORD = /[\p{L}\p{M}]+/gu;
const WORD_CHAR = String.raw`[\p{L}\p{M}\p{N}]`;

const IT_ADVERB_EXCEPTIONS = new Set([
  "mente", "demente", "clemente", "veemente", "semente", "fremente", "gemente", "tremente",
]);
const EN_ADVERB_EXCEPTIONS = new Set([
  "only", "family", "early", "holy", "ugly", "reply", "supply", "apply", "belly", "jelly", "rally",
  "ally", "fly", "july", "italy", "lily", "silly", "friendly", "lovely", "lonely", "likely", "daily",
  "imply", "comply", "multiply", "assembly", "anomaly", "monopoly", "butterfly", "bully", "hilly",
  "jolly", "folly", "sicily",
]);

/** True if `word` is an adverb we flag: Italian "-mente" or English "-ly". */
export function isAdverb(word: string, lang: Lang): boolean {
  const w = word.toLowerCase();
  if (lang === "it") return w.length >= 8 && w.endsWith("mente") && !IT_ADVERB_EXCEPTIONS.has(w);
  return w.length >= 5 && w.endsWith("ly") && !EN_ADVERB_EXCEPTIONS.has(w);
}

/** True if the word at `start` opens a sentence (only quotes, dashes, brackets or spaces since the last terminator). */
function atSentenceStart(text: string, start: number): boolean {
  for (let i = start - 1; i >= 0; i--) {
    const c = text[i];
    if (c === "\n" || c === "." || c === "!" || c === "?" || c === "…" || c === ":") return true;
    if (/[\s«»“”"'‘’—–\-([]/u.test(c)) continue;
    return false;
  }
  return true;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Finds echoes (the same content word again within `window` words), adverbs and the
 * writer's tics. Results are sorted by start and never overlap: a tic wins over an
 * echo, an echo over an adverb.
 */
export function findRepetitions(
  text: string,
  lang: Lang,
  opts: { window?: number; tics?: string[] } = {},
): Finding[] {
  const window = opts.window ?? 50;
  const stop = STOPWORDS[lang];
  const tics: Finding[] = [];
  const echoes: Finding[] = [];
  const adverbs: Finding[] = [];

  for (const tic of opts.tics ?? []) {
    const parts = tic.trim().split(/\s+/u).filter(Boolean).map(escapeRegExp);
    if (parts.length === 0) continue;
    const re = new RegExp(`(?<!${WORD_CHAR})${parts.join("\\s+")}(?!${WORD_CHAR})`, "giu");
    for (const m of text.matchAll(re)) {
      tics.push({ start: m.index, end: m.index + m[0].length, word: m[0], kind: "tic" });
    }
  }

  const last = new Map<string, { index: number; start: number }>();
  let index = 0;
  for (const m of text.matchAll(WORD)) {
    const word = m[0];
    const start = m.index;
    const end = start + word.length;
    const lower = word.toLowerCase();
    index++;
    if (isAdverb(word, lang)) adverbs.push({ start, end, word, kind: "adverb" });
    if (word.length < 4 || stop.has(lower)) continue;
    if (/^\p{Lu}/u.test(word) && !atSentenceStart(text, start)) continue; // a name
    const key = stem(lower, lang);
    const prev = last.get(key);
    if (prev && index - prev.index <= window) {
      echoes.push({ start, end, word, kind: "echo", first: prev.start });
    }
    last.set(key, { index, start });
  }

  // Keep the highest-priority finding for any overlapping range. Echoes and adverbs are
  // single words, so they can only collide on the very same word.
  const kept: Finding[] = [];
  const covered = new Uint8Array(text.length);
  const free = (f: Finding) => !covered.subarray(f.start, f.end).includes(1);
  tics.sort((a, b) => a.start - b.start || b.end - a.end);
  for (const f of [...tics, ...echoes, ...adverbs]) {
    if (!free(f)) continue;
    covered.fill(1, f.start, f.end);
    kept.push(f);
  }
  return kept.sort((a, b) => a.start - b.start);
}
