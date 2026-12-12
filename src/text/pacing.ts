/**
 * Pacing statistics for a scene of plain text: words, sentences, sentence length and how
 * much of it is dialogue. Offsets are UTF-16 indices; no DOM.
 */

export interface SceneStats {
  words: number;
  sentences: number;
  avgSentence: number;
  /** 0..1 share of words inside dialogue */
  dialogueShare: number;
  longestSentence: number;
}

/** A word, keeping elisions and contractions together ("l'altro", "don't"). */
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;

/** Quoted speech, and lines opened by an em/en dash (Italian style). */
const DIALOGUE = [/«[^»]*»/gu, /“[^”]*”/gu, /"[^"\n]*"/gu, /^[ \t]*[—–].*$/gmu];

/**
 * Sentence ends: a run of terminators plus any closing quotes/brackets, followed by
 * whitespace or the end. A newline also ends a sentence (headings, dialogue lines).
 */
const BOUNDARY = /([.!?…]+)[»”"'’)\]]*(?=\s|$)|\n/gu;

/** Abbreviations whose period does not end a sentence (lowercase, without the dot). */
const ABBREVIATIONS = new Set([
  "sig", "sigg", "dott", "prof", "avv", "ing", "mr", "mrs", "ms", "dr", "st", "jr", "sr",
]);

/** Ranges [start, end) of dialogue in `text`. */
function dialogueRanges(text: string): [number, number][] {
  const ranges: [number, number][] = [];
  for (const re of DIALOGUE) {
    for (const m of text.matchAll(re)) ranges.push([m.index, m.index + m[0].length]);
  }
  return ranges;
}

/** True if the period at `dot` closes an abbreviation like "Sig." or an initial like "J.". */
function isAbbreviation(text: string, dot: number): boolean {
  const before = /[\p{L}]+$/u.exec(text.slice(Math.max(0, dot - 8), dot))?.[0];
  if (!before) return false;
  if (before.length === 1 && /\p{Lu}/u.test(before)) return true;
  return ABBREVIATIONS.has(before.toLowerCase());
}

/** Word count, sentence count and length, and dialogue share of a scene. */
export function sceneStats(text: string): SceneStats {
  const ranges = dialogueRanges(text);
  const inDialogue = (i: number) => ranges.some(([s, e]) => i >= s && i < e);

  // Sentence boundaries as end offsets, in order.
  const ends: number[] = [];
  for (const m of text.matchAll(BOUNDARY)) {
    if (m[1] === "." && isAbbreviation(text, m.index)) continue;
    ends.push(m.index + m[0].length);
  }

  let words = 0;
  let dialogue = 0;
  let sentences = 0;
  let longest = 0;
  let current = 0;
  let e = 0;
  const close = () => {
    if (current > 0) {
      sentences++;
      longest = Math.max(longest, current);
    }
    current = 0;
  };
  for (const m of text.matchAll(WORD)) {
    while (e < ends.length && ends[e] <= m.index) {
      close();
      e++;
    }
    words++;
    current++;
    if (inDialogue(m.index)) dialogue++;
  }
  close();

  return {
    words,
    sentences,
    avgSentence: sentences ? words / sentences : 0,
    dialogueShare: words ? dialogue / words : 0,
    longestSentence: longest,
  };
}
