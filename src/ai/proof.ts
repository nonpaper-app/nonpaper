import { ollamaGenerate } from "./ollama";
import { languageName, parseJson } from "./local";
import type { ProofKind, ProofSuggestion } from "../data/sample";

/**
 * The proofreader and the anachronism check. Both only point at the writer's own words:
 * every finding quotes the text exactly, and a correction is applied only if the writer accepts it.
 */

export const aiProofKinds = ["typo", "accent", "grammar", "punctuation", "consistency"] as const;

/** Splits a long scene into pieces a small local model reads well, at paragraph breaks. */
export function chunks(text: string, size = 3500): string[] {
  const out: string[] = [];
  let cur = "";
  for (const p of text.split(/\n+/)) {
    if (cur && cur.length + p.length > size) {
      out.push(cur);
      cur = "";
    }
    cur += (cur ? "\n" : "") + p;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

export function proofPrompt(text: string, o: { manuscript: string; notes: string; dictionary: string[]; poetry?: boolean }) {
  return `You are a careful proofreader of ${languageName(o.manuscript)} fiction. You never rewrite style, never improve sentences, never change word choice.
Find only real mistakes: typos, wrong or missing accents, apostrophe errors, grammar and agreement errors, clear punctuation errors, and a name spelled differently from elsewhere in the text.
Leave alone: dialect, archaisms, deliberate repetition, unusual but valid punctuation, sentence fragments, the writer's voice.
These words are correct on purpose: ${o.dictionary.join(", ") || "(none)"}.

For each mistake give:
- "kind": one of ${aiProofKinds.join(", ")}
- "original": the wrong words copied EXACTLY from the text (as short as possible, 1 to 4 words)
- "replacement": the corrected words
- "context": 5 to 10 words copied exactly from the text around the mistake, containing "original"
- "note": one short sentence in ${languageName(o.notes)} explaining the rule
If there are no mistakes, return an empty list. Do not invent mistakes.

Text:
"""
${text}
"""

Answer with JSON only: {"findings": [{"kind": "...", "original": "...", "replacement": "...", "context": "...", "note": "..."}]}`;
}

export const proofSchema = {
  type: "object",
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: [...aiProofKinds] },
          original: { type: "string" },
          replacement: { type: "string" },
          context: { type: "string" },
          note: { type: "string" },
        },
        required: ["kind", "original", "replacement", "context", "note"],
      },
    },
  },
  required: ["findings"],
} as const;

export function anachronismPrompt(text: string, o: { year: number; places: string[]; notes: string }) {
  return `You are a historian helping a novelist. The story is set in ${o.year}${o.places.length ? `, in or around ${o.places.join(", ")}` : ""}.
Read the passage and find anachronisms: objects, technologies, brands, foods, customs, institutions, prices, units, idioms or words that did not exist or were not used there in ${o.year}.
Only report things you are confident about. Do not report style. Do not rewrite anything.

For each one give:
- "quote": the words copied EXACTLY from the text (1 to 6 words)
- "context": 5 to 10 words copied exactly from the text around it, containing "quote"
- "since": the year it appeared or came into use, if known, else 0
- "note": one or two short sentences in ${languageName(o.notes)}: why it is out of place, and what existed instead in ${o.year}

Passage:
"""
${text}
"""

Answer with JSON only: {"findings": [{"quote": "...", "context": "...", "since": 1950, "note": "..."}]}`;
}

export const anachronismSchema = {
  type: "object",
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: { quote: { type: "string" }, context: { type: "string" }, since: { type: "integer" }, note: { type: "string" } },
        required: ["quote", "context", "since", "note"],
      },
    },
  },
  required: ["findings"],
} as const;

let seq = 0;
const findingId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const findings = (answer: string) => {
  const data = parseJson(answer) as { findings?: unknown } | null;
  return Array.isArray(data?.findings) ? (data.findings as Record<string, unknown>[]) : [];
};

/**
 * Keeps only findings that quote the text exactly: a model that invents or misquotes words is ignored.
 * `context` must contain the quote and be in the text; if the context is wrong but the quote is unique, the quote is enough.
 */
function anchor(text: string, quote: string, context: string) {
  if (!quote || !text.includes(quote)) return null;
  if (context && context.includes(quote) && text.includes(context)) return context;
  return text.indexOf(quote) === text.lastIndexOf(quote) ? quote : null;
}

export function parseProofs(answer: string, text: string, sceneId: string, by: string, dictionary: string[]): ProofSuggestion[] {
  const dict = new Set(dictionary.map((w) => w.toLowerCase()));
  const out: ProofSuggestion[] = [];
  for (const f of findings(answer)) {
    const original = str(f.original);
    const replacement = typeof f.replacement === "string" ? f.replacement : "";
    const kind = (aiProofKinds as readonly string[]).includes(str(f.kind)) ? (str(f.kind) as ProofKind) : "typo";
    const context = anchor(text, original, str(f.context));
    if (!context || replacement === original || dict.has(original.toLowerCase())) continue;
    if (out.some((p) => p.original === original && p.context === context)) continue;
    out.push({ id: findingId("pf"), sceneId, kind, original, replacement, context, note: str(f.note), by });
  }
  return out;
}

export function parseAnachronisms(answer: string, text: string, sceneId: string, by: string): ProofSuggestion[] {
  const out: ProofSuggestion[] = [];
  for (const f of findings(answer)) {
    const quote = str(f.quote);
    const context = anchor(text, quote, str(f.context));
    if (!context || out.some((p) => p.original === quote)) continue;
    const since = typeof f.since === "number" && f.since > 0 ? f.since : undefined;
    out.push({ id: findingId("an"), sceneId, kind: "anachronism", original: quote, context, note: str(f.note), since, by });
  }
  return out;
}

export interface RunOpts {
  ollamaUrl: string;
  model: string;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

async function eachChunk(text: string, o: RunOpts, run: (piece: string) => Promise<ProofSuggestion[]>) {
  const pieces = chunks(text);
  const all: ProofSuggestion[] = [];
  for (let i = 0; i < pieces.length; i++) {
    o.onProgress?.(i, pieces.length);
    all.push(...(await run(pieces[i])));
  }
  o.onProgress?.(pieces.length, pieces.length);
  return all;
}

export function proofread(text: string, sceneId: string, p: { manuscript: string; notes: string; dictionary: string[] }, o: RunOpts) {
  return eachChunk(text, o, async (piece) => {
    const answer = await ollamaGenerate(o.ollamaUrl, o.model, proofPrompt(piece, p), o.signal, { format: proofSchema, temperature: 0 });
    return parseProofs(answer, text, sceneId, o.model, p.dictionary);
  });
}

export function findAnachronisms(text: string, sceneId: string, p: { year: number; places: string[]; notes: string }, o: RunOpts) {
  return eachChunk(text, o, async (piece) => {
    const answer = await ollamaGenerate(o.ollamaUrl, o.model, anachronismPrompt(piece, p), o.signal, { format: anachronismSchema, temperature: 0 });
    return parseAnachronisms(answer, text, sceneId, o.model);
  });
}
