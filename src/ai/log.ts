/**
 * The AI log: every proposal an AI made in this project, who made it and what the writer did with it.
 * It is saved with the project (ai-log.json) and is the basis of the authorship statement.
 * It never stores the writer's text, only short references to it.
 */

export type AiRole = "proofreader" | "advisor" | "researcher" | "sketch" | "continuity" | "characters" | "cover";
export type AiOutcome = "proposed" | "accepted" | "rejected" | "seen" | "saved" | "kept" | "discarded" | "lapsed";

export interface AiEvent {
  id: string;
  /** ISO date and time. */
  at: string;
  role: AiRole;
  /** The model or service, e.g. "gemma4:12b" or "Claude". */
  by: string;
  /** What it was about: a scene id, a question, a binder item. */
  about?: string;
  /** One line: «qual'è → qual è», «3 shots», «a question on trams in 1923». */
  what: string;
  outcome: AiOutcome;
  /** For accepted corrections: how many characters of the text changed. */
  chars?: number;
}

let seq = 0;
export const aiEventId = () => `ai-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export function aiEvent(e: Omit<AiEvent, "id" | "at">): AiEvent {
  return { id: aiEventId(), at: new Date().toISOString(), ...e };
}

export interface AiSummary {
  total: number;
  byRole: Partial<Record<AiRole, number>>;
  corrections: { proposed: number; accepted: number; rejected: number; chars: number };
  /** Models and services used, with how many proposals each. */
  by: Record<string, number>;
  first?: string;
  last?: string;
}

/** Older projects may have logged storyboard suggestions made with the built-in rules. */
export const isModelEvent = (e: AiEvent) => e.role !== "sketch" || e.by !== "sample";

/** Counts the log for the authorship statement. An event that changed outcome later counts once, with its last outcome. */
export function summarize(log: AiEvent[]): AiSummary {
  const s: AiSummary = { total: 0, byRole: {}, corrections: { proposed: 0, accepted: 0, rejected: 0, chars: 0 }, by: {} };
  for (const e of log) {
    if (!isModelEvent(e)) continue;
    s.total++;
    s.byRole[e.role] = (s.byRole[e.role] ?? 0) + 1;
    s.by[e.by] = (s.by[e.by] ?? 0) + 1;
    if (e.role === "proofreader") {
      s.corrections.proposed++;
      if (e.outcome === "accepted") {
        s.corrections.accepted++;
        s.corrections.chars += e.chars ?? 0;
      }
      if (e.outcome === "rejected") s.corrections.rejected++;
    }
    if (!s.first || e.at < s.first) s.first = e.at;
    if (!s.last || e.at > s.last) s.last = e.at;
  }
  return s;
}

/** Updates the outcome of a logged proposal (e.g. a correction accepted after being proposed). */
export function settle(log: AiEvent[], id: string, outcome: AiOutcome, extra: Partial<AiEvent> = {}): AiEvent[] {
  return log.map((e) => (e.id === id ? { ...e, ...extra, outcome } : e));
}
