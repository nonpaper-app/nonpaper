import { ollamaGenerate } from "./ollama";
import { parseJson } from "./local";
import { personKey } from "./continuity";

/**
 * Character sheets proposed from the manuscript: who appears, where first, and what the text says about them.
 * A kept proposal becomes a sheet made only of quotes from the book, with the scene each comes from.
 */

export interface CharacterProposal {
  id: string;
  name: string;
  aliases: string[];
  firstDoc: string;
  /** How many scenes they appear in. */
  scenes: number;
  quotes: { docId: string; quote: string }[];
}

export function peoplePrompt(text: string) {
  return `List the people who appear or are named in this passage of a novel (not places, not animals unless they are characters).
For each one give "name" (the fullest form used in the text), "aliases" (other names or nicknames used for them in this passage)
and "quotes": up to 3 short phrases copied EXACTLY from the passage that describe them (appearance, age, job, character). Leave quotes empty if none.

Passage:
"""
${text}
"""

Answer with JSON only: {"people": [{"name": "...", "aliases": ["..."], "quotes": ["..."]}]}`;
}

export const peopleSchema = {
  type: "object",
  properties: {
    people: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, aliases: { type: "array", items: { type: "string" } }, quotes: { type: "array", items: { type: "string" } } },
        required: ["name", "aliases", "quotes"],
      },
    },
  },
  required: ["people"],
} as const;

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : []);

/** Merges what each scene says into one proposal per person; people who already have a sheet are left out. */
export function mergePeople(
  perDoc: { docId: string; text: string; answer: string }[],
  existing: string[],
): CharacterProposal[] {
  const byKey = new Map<string, CharacterProposal>();
  const known = [...existing];
  let seq = 0;
  // The scenes each person appears in.
  const seen = new Map<string, Set<string>>();
  for (const { docId, text, answer } of perDoc) {
    const data = parseJson(answer) as { people?: unknown } | null;
    if (!Array.isArray(data?.people)) continue;
    for (const p of data.people as Record<string, unknown>[]) {
      const name = typeof p.name === "string" ? p.name.trim() : "";
      // A name the text never uses is not a character of this book.
      // Only proper names: «un uomo» or «the waiter» is not a character to give a sheet to.
      if (!name || !/^\p{Lu}/u.test(name) || !text.includes(name.split(/\s+/)[0])) continue;
      const key = personKey(name, known);
      if (existing.some((e) => personKey(e, existing) === key)) continue;
      const cur = byKey.get(key) ?? { id: `cp-${Date.now().toString(36)}-${seq++}`, name, aliases: [], firstDoc: docId, scenes: 0, quotes: [] };
      if (name.length > cur.name.length) cur.name = name;
      for (const a of strings(p.aliases)) if (a !== cur.name && !cur.aliases.includes(a)) cur.aliases.push(a);
      for (const q of strings(p.quotes)) if (text.includes(q) && cur.quotes.length < 6 && !cur.quotes.some((x) => x.quote === q)) cur.quotes.push({ docId, quote: q });
      const docs = seen.get(cur.id) ?? new Set<string>();
      docs.add(docId);
      seen.set(cur.id, docs);
      cur.scenes = docs.size;
      byKey.set(key, cur);
      if (!known.includes(cur.name)) known.push(cur.name);
    }
  }
  return [...byKey.values()].sort((a, b) => b.scenes - a.scenes);
}

export async function proposeCharacters(o: {
  docs: { id: string; text: string }[];
  existing: string[];
  ollamaUrl: string;
  model: string;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}) {
  const perDoc: { docId: string; text: string; answer: string }[] = [];
  const docs = o.docs.filter((d) => d.text.trim());
  for (let i = 0; i < docs.length; i++) {
    o.onProgress?.(i, docs.length);
    const answer = await ollamaGenerate(o.ollamaUrl, o.model, peoplePrompt(docs[i].text), o.signal, { format: peopleSchema, temperature: 0, numCtx: 8192 });
    perDoc.push({ docId: docs[i].id, text: docs[i].text, answer });
  }
  o.onProgress?.(docs.length, docs.length);
  return mergePeople(perDoc, o.existing);
}
