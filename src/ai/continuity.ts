import { ollamaGenerate } from "./ollama";
import { languageName, parseJson } from "./local";

/**
 * Continuity across the whole book, in two passes.
 * 1. From every scene (and character sheet) the model copies out the facts about people, each with its exact quote.
 * 2. Facts about the same person and the same thing are compared: ages against birth dates are checked here, in code;
 *    the rest goes back to the model, which only says which differences are real contradictions.
 * Nothing is rewritten: every issue points at the quotes, which open the scene.
 */

export const attributes = ["age", "eyes", "hair", "appearance", "job", "family", "home", "relation", "other"] as const;
export type Attribute = (typeof attributes)[number];

export interface Fact {
  docId: string;
  who: string;
  attribute: Attribute;
  value: string;
  quote: string;
}

export interface Issue {
  id: string;
  who: string;
  text: string;
  refs: { docId: string; quote: string }[];
  /** Found by the age check in code rather than by the model. */
  computed?: boolean;
}

export function factsPrompt(text: string) {
  return `Read this passage from a novel and list the facts it states about people: age, eye colour, hair, appearance, job, family, where they live, relations between people, other stable facts.
Only facts stated in the passage, not guesses. Use the name the text uses.
For each fact give "who", "attribute" (one of ${attributes.join(", ")}), "value" (a few words; for age only the number) and "quote" (the words copied EXACTLY from the passage, at most 12).

Passage:
"""
${text}
"""

Answer with JSON only: {"facts": [{"who": "...", "attribute": "...", "value": "...", "quote": "..."}]}`;
}

export const factsSchema = {
  type: "object",
  properties: {
    facts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          who: { type: "string" },
          attribute: { type: "string", enum: [...attributes] },
          value: { type: "string" },
          quote: { type: "string" },
        },
        required: ["who", "attribute", "value", "quote"],
      },
    },
  },
  required: ["facts"],
} as const;

export function parseFacts(answer: string, text: string, docId: string): Fact[] {
  const data = parseJson(answer) as { facts?: unknown } | null;
  if (!Array.isArray(data?.facts)) return [];
  const out: Fact[] = [];
  for (const f of data.facts as Record<string, unknown>[]) {
    const who = typeof f.who === "string" ? f.who.trim() : "";
    const value = typeof f.value === "string" ? f.value.trim() : "";
    const quote = typeof f.quote === "string" ? f.quote.trim() : "";
    const attribute = (attributes as readonly string[]).includes(f.attribute as string) ? (f.attribute as Attribute) : "other";
    // A quote that is not in the text is a model's invention: drop the fact.
    if (!who || !value || !quote || !text.includes(quote)) continue;
    out.push({ docId, who, attribute, value, quote });
  }
  return out;
}

/** "Caterina Vidali", "Caterina", "la Vidali" → "caterina": people are grouped by the first name they share with a sheet. */
export function personKey(who: string, known: string[]) {
  const words = who
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  for (const k of known) {
    const parts = k.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/\s+/);
    if (parts.some((p) => words.includes(p))) return parts[0];
  }
  return words[words.length > 1 && /^(il|la|lo|the|mr|mrs|signor|signora|dottor)$/.test(words[0]) ? 1 : 0] ?? who.toLowerCase();
}

/** Age in whole years on a date ("YYYY-MM-DD…" or "YYYY"), or a range when only the year of birth is known. */
export function ageOn(born: string, when: string): [number, number] | null {
  const b = /^(\d{4})(?:-(\d{2})-(\d{2}))?/.exec(born);
  const d = /^(\d{4})(?:-(\d{2})-(\d{2}))?/.exec(when);
  if (!b || !d) return null;
  const years = Number(d[1]) - Number(b[1]);
  if (!b[2] || !d[2]) return [years - 1, years];
  const before = Number(d[2]) * 100 + Number(d[3]) < Number(b[2]) * 100 + Number(b[3]);
  const age = before ? years - 1 : years;
  return [age, age];
}

let seq = 0;
const issueId = () => `ct-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Stated ages that do not match the birth date in the character sheet and the scene's date. */
export function ageIssues(
  facts: Fact[],
  people: { name: string; born?: string }[],
  when: (docId: string) => string | undefined,
  describe: (o: { who: string; stated: number; expected: string }) => string,
): Issue[] {
  const known = people.map((p) => p.name);
  const issues: Issue[] = [];
  for (const f of facts) {
    if (f.attribute !== "age") continue;
    const stated = Number(/\d+/.exec(f.value)?.[0]);
    const person = people.find((p) => personKey(p.name, known) === personKey(f.who, known));
    const date = when(f.docId);
    if (!person?.born || !date || !Number.isFinite(stated)) continue;
    const range = ageOn(person.born, date);
    if (!range || (stated >= range[0] && stated <= range[1])) continue;
    issues.push({
      id: issueId(),
      who: person.name,
      text: describe({ who: person.name, stated, expected: range[0] === range[1] ? String(range[0]) : `${range[0]}–${range[1]}` }),
      refs: [{ docId: f.docId, quote: f.quote }],
      computed: true,
    });
  }
  return issues;
}

const comparable: Attribute[] = ["eyes", "hair", "job", "family"];

/** Groups of facts about the same person and thing that say different things: the candidates for the model to judge. */
export function candidates(facts: Fact[], known: string[]) {
  const groups = new Map<string, Fact[]>();
  for (const f of facts) {
    // Only clear-cut facts are compared: where someone lives or what they look like changes with wording and time.
    if (!comparable.includes(f.attribute)) continue;
    const key = `${personKey(f.who, known)}|${f.attribute}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.values()].filter((g) => new Set(g.map((f) => f.value.toLowerCase())).size > 1 && new Set(g.map((f) => f.docId)).size > 1);
}

export function judgePrompt(groups: Fact[][], titleOf: (docId: string) => string, notesLang: string) {
  const list = groups
    .map((g, i) => `Group ${i}: ${g[0].who}, ${g[0].attribute}\n${g.map((f) => `  - "${f.quote}" (${titleOf(f.docId)})`).join("\n")}`)
    .join("\n\n");
  return `These are statements from different scenes of a novel about the same person and the same thing.
For each group decide whether they contradict each other (a real continuity error) or are compatible (change over time, different wording, a nickname, a disguise, a point of view).
Two statements about different things are NOT a contradiction (buying tobacco and wearing a coat say nothing against each other).
Give a verdict for every group: "contradiction" true only if both cannot be true of the same person at the same time.
"text": one short sentence in ${languageName(notesLang)} saying what does not match (empty if no contradiction). Do not suggest rewrites.

${list}

Answer with JSON only: {"verdicts": [{"group": 0, "contradiction": false, "text": ""}]}`;
}

export const judgeSchema = {
  type: "object",
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        properties: { group: { type: "integer" }, contradiction: { type: "boolean" }, text: { type: "string" } },
        required: ["group", "contradiction", "text"],
      },
    },
  },
  required: ["verdicts"],
} as const;

export interface ContinuityInput {
  docs: { id: string; title: string; text: string; when?: string }[];
  people: { name: string; born?: string }[];
  notesLang: string;
  ollamaUrl: string;
  model: string;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  /** Facts already extracted from unchanged texts, by a hash of the text: rereading a long book is slow. */
  cache: Map<string, Fact[]>;
  describeAge: (o: { who: string; stated: number; expected: string }) => string;
}

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
};

export async function checkContinuity(o: ContinuityInput): Promise<Issue[]> {
  const facts: Fact[] = [];
  const docs = o.docs.filter((d) => d.text.trim());
  for (let i = 0; i < docs.length; i++) {
    o.onProgress?.(i, docs.length + 1);
    const d = docs[i];
    const key = `${d.id}|${hash(d.text)}`;
    let found = o.cache.get(key);
    if (!found) {
      const answer = await ollamaGenerate(o.ollamaUrl, o.model, factsPrompt(d.text), o.signal, { format: factsSchema, temperature: 0, numCtx: 8192 });
      found = parseFacts(answer, d.text, d.id);
      o.cache.set(key, found);
    }
    facts.push(...found);
  }
  o.onProgress?.(docs.length, docs.length + 1);
  const whenOf = (id: string) => o.docs.find((d) => d.id === id)?.when;
  const titleOf = (id: string) => o.docs.find((d) => d.id === id)?.title ?? id;
  const issues = ageIssues(facts, o.people, whenOf, o.describeAge);
  const groups = candidates(facts, o.people.map((p) => p.name));
  if (groups.length) {
    const answer = await ollamaGenerate(o.ollamaUrl, o.model, judgePrompt(groups, titleOf, o.notesLang), o.signal, {
      format: judgeSchema,
      temperature: 0,
      numCtx: 8192,
    });
    const data = parseJson(answer) as { verdicts?: { group?: number; contradiction?: boolean; text?: string }[] } | null;
    for (const it of data?.verdicts ?? []) {
      const g = typeof it.group === "number" ? groups[it.group] : undefined;
      if (!g || it.contradiction !== true || !it.text) continue;
      issues.push({ id: issueId(), who: g[0].who, text: it.text.trim(), refs: g.map((f) => ({ docId: f.docId, quote: f.quote })) });
    }
  }
  o.onProgress?.(docs.length + 1, docs.length + 1);
  return issues;
}
