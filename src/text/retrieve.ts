/**
 * Passage retrieval for "ask your manuscript": split documents into paragraphs and rank
 * them against a question with BM25. Local and deterministic; the passages are then handed
 * to the AI as sources, it never writes into them.
 */

import { FOLDED_STOPWORDS, foldAccents, stem, type Lang } from "./repetitions";

export interface Passage {
  docId: string;
  /** index of the paragraph among the doc's non-empty passages */
  paragraph: number;
  text: string;
}

const BLOCK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, blockquote";

/**
 * The non-empty block-level paragraphs (p, h1-h6, li, blockquote) of the given docs, in
 * the order of `ids`. A block that contains other such blocks (a blockquote of paragraphs)
 * is represented by its inner blocks only. Unknown ids are skipped.
 */
export function passagesOf(docs: Record<string, string>, ids: string[]): Passage[] {
  const out: Passage[] = [];
  const parser = new DOMParser();
  for (const docId of ids) {
    const html = docs[docId];
    if (html === undefined) continue;
    const body = parser.parseFromString(html, "text/html").body;
    let paragraph = 0;
    for (const el of body.querySelectorAll(BLOCK_SELECTOR)) {
      if (el.querySelector(BLOCK_SELECTOR)) continue;
      const text = (el.textContent ?? "").replace(/\s+/gu, " ").trim();
      if (text) out.push({ docId, paragraph: paragraph++, text });
    }
  }
  return out;
}

/** Lowercased, accent-folded, stemmed content tokens of `text`. */
export function terms(text: string, lang: Lang): string[] {
  const stop = FOLDED_STOPWORDS[lang];
  const out: string[] = [];
  for (const [word] of foldAccents(text).matchAll(/[\p{L}\p{N}]+/gu)) {
    if (word.length < 2 || stop.has(word)) continue;
    out.push(stem(word, lang));
  }
  return out;
}

const K1 = 1.2;
const B = 0.75;

/**
 * Ranks passages against `question` with BM25 (k1 1.2, b 0.75). Only passages with a
 * positive score are returned, best first, ties in document order, at most `limit`.
 */
export function rankPassages(
  passages: Passage[],
  question: string,
  lang: Lang,
  limit = 12,
): (Passage & { score: number })[] {
  const query = [...new Set(terms(question, lang))];
  if (query.length === 0 || passages.length === 0) return [];

  const docs = passages.map((p) => {
    const tf = new Map<string, number>();
    const ts = terms(p.text, lang);
    for (const t of ts) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { tf, length: ts.length };
  });
  const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / docs.length || 1;
  const n = docs.length;
  const idf = new Map<string, number>();
  for (const q of query) {
    const df = docs.reduce((count, d) => count + (d.tf.has(q) ? 1 : 0), 0);
    idf.set(q, Math.log(1 + (n - df + 0.5) / (df + 0.5)));
  }

  const scored = passages.map((p, i) => {
    const { tf, length } = docs[i];
    let score = 0;
    for (const q of query) {
      const f = tf.get(q);
      if (!f) continue;
      score += (idf.get(q) ?? 0) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * length) / avgLength)));
    }
    return { ...p, score, order: i };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map(({ order: _order, ...rest }) => rest);
}
