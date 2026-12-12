import type { ChatMessage } from "./ollama";
import { languageName } from "./local";

/**
 * The advisor: readers with different eyes who comment on a scene. They never rewrite it.
 * What they may read beyond the scene (character sheets, places, timeline) is up to the writer.
 */

export const personas = ["editor", "beta", "continuity", "dialogue"] as const;
export type Persona = (typeof personas)[number];

const roles: Record<Persona, string> = {
  editor:
    "a demanding literary editor. You look at structure, tension, clarity, what the scene wants and whether it gets it, what is explained too much. You are direct and specific, never flattering.",
  beta:
    "a beta reader who loves this genre. You say honestly what you felt while reading, where you got bored or confused, what you want to know next. You speak as a reader, not as a teacher.",
  continuity:
    "a continuity checker. You compare the scene with the character sheets, places and timeline you are given and point out contradictions: names, ages, dates, eye colour, who knows what, where people are. If nothing contradicts, say so briefly.",
  dialogue:
    "a dialogue coach. You listen to how each character speaks: rhythm, vocabulary, length of lines, tics. You point out characters who sound alike, lines that explain too much, and lines that sound written rather than spoken.",
};

export interface AdvisorContext {
  title: string;
  /** The scene as plain text. */
  scene: string;
  /** Only if the writer allowed it: character sheets, places, timeline, and dialogue from other scenes. */
  project?: string;
}

export function advisorSystem(persona: Persona, ctx: AdvisorContext, notesLang: string) {
  return `You are ${roles[persona]}
You are helping a novelist revise. Rules you never break:
- Never rewrite the text, never propose replacement sentences, never continue the story, never write dialogue for the author.
- Comment, point at passages by quoting at most a few words between «», and ask questions that help the author decide.
- Be concise: at most 150 words, plain prose, no headings, no lists unless they are really needed.
- Write in ${languageName(notesLang)}.

The scene "${ctx.title}":
"""
${ctx.scene || "(the scene is still empty)"}
"""${
    ctx.project
      ? `

What the author lets you read about the rest of the project:
"""
${ctx.project}
"""`
      : ""
  }`;
}

export type Exchange = { from: "you" | Persona; text: string };

/** The conversation so far, as chat messages. Only the last few exchanges go back, to keep small models focused. */
export function advisorMessages(persona: Persona, ctx: AdvisorContext, history: Exchange[], question: string, notesLang: string): ChatMessage[] {
  const recent = history.slice(-6);
  return [
    { role: "system", content: advisorSystem(persona, ctx, notesLang) },
    ...recent.map((m): ChatMessage => ({ role: m.from === "you" ? "user" : "assistant", content: m.text })),
    { role: "user", content: question },
  ];
}

/** Dialogue lines of a text: «…», “…”, "…" or paragraphs opening with a dash. */
export function dialogueOf(text: string) {
  const lines: string[] = [];
  for (const p of text.split(/\n+/)) {
    if (/^\s*[—–-]\s/.test(p)) lines.push(p.trim());
    else for (const m of p.matchAll(/«[^»]+»|“[^”]+”|"[^"]+"/g)) lines.push(m[0]);
  }
  return lines;
}
