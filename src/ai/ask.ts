import { ollamaGenerate } from "./ollama";
import { languageName } from "./local";
import { rankPassages, type Passage } from "../text/retrieve";
import type { ResearchAnswer, Source } from "./research";

/**
 * Questions to your own manuscript: «in which chapter does Marta meet Luca?».
 * The answer may only cite passages of the book, each one a link that opens the scene.
 * Without a local model, the passages themselves are the answer.
 */

export const sceneLink = (docId: string, paragraph: number) => `nonpaper:${docId}#${paragraph}`;

export function parseSceneLink(url: string) {
  const m = /^nonpaper:(.+)#(\d+)$/.exec(url);
  return m ? { docId: m[1], paragraph: Number(m[2]) } : null;
}

const snippet = (s: string, max = 140) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export function askPrompt(question: string, passages: (Passage & { title: string })[], lang: string) {
  const list = passages.map((p, i) => `[${i + 1}] (${p.title}) ${p.text}`).join("\n");
  return `You answer questions about a novel using ONLY the numbered passages below, which are quoted from it.
Answer in ${languageName(lang)}, in at most 80 words. After each fact put the number of the passage it comes from, like [2].
If the passages do not contain the answer, say that you did not find it in the manuscript. Never invent, never add events, never write new text for the novel.

Passages:
${list}

Question: ${question}`;
}

export async function askManuscript(
  question: string,
  passages: Passage[],
  titleOf: (docId: string) => string,
  o: { lang: string; ollamaUrl: string; model: string | null; signal?: AbortSignal },
): Promise<ResearchAnswer & { found: number }> {
  const top = rankPassages(passages, question, o.lang.startsWith("it") ? "it" : "en", 10).map((p) => ({ ...p, title: titleOf(p.docId) }));
  const asSource = (p: (typeof top)[number]): Source => ({ title: `${p.title}: «${snippet(p.text)}»`, url: sceneLink(p.docId, p.paragraph) });
  if (!top.length) return { text: "", sources: [], by: "nonpaper", found: 0 };
  if (!o.model) return { text: "", sources: top.slice(0, 6).map(asSource), by: "nonpaper", found: top.length };
  const answer = await ollamaGenerate(o.ollamaUrl, o.model, askPrompt(question, top, o.lang), o.signal, { temperature: 0, numCtx: 8192 });
  // Only the passages it actually cites become sources, in the order it cites them.
  const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]) - 1).filter((i, k, all) => top[i] && all.indexOf(i) === k);
  const sources = (cited.length ? cited.map((i) => top[i]) : top.slice(0, 3)).map(asSource);
  return { text: answer.replace(/\s*\[\d+\](?:\s*\[\d+\])*/g, (m) => (m.trim() ? "" : m)).trim(), sources, by: o.model, found: top.length };
}
