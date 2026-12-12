import type { RevisionColour } from "./elements";

/**
 * Production drafts: revisions in colour, locked scene numbers and locked pages, as film and TV
 * productions use them once a script is shared with a crew.
 * - Revision: text typed while a revision is on carries its colour; changed lines get a «*» in the
 *   right margin, and changed pages say which revision they belong to.
 * - Lock: scene numbers and page breaks are frozen. A new scene between 12 and 13 is 12A; a new page
 *   after 23 is 23A; a scene cut keeps its number with OMITTED; a page that empties says OMITTED.
 */

export interface ScriptRevision {
  colour: RevisionColour;
  /** ISO date the revision started. */
  date: string;
}

export interface ScriptLock {
  /** ISO date. */
  date: string;
  /** The paper the pages were counted on: exports keep it, or the breaks would move. */
  paper: "a4" | "letter";
  /** Scene ids in order when the script was locked: their position is their number. */
  scenes: string[];
  /** Each locked page: its label and the ids of the paragraphs that start on it. */
  pages: { label: string; pids: string[] }[];
}

export interface Production {
  /** Every revision so far, oldest first. */
  revisions?: ScriptRevision[];
  /** Whether new text is being marked with the last revision's colour. */
  revising?: boolean;
  lock?: ScriptLock;
}

/** The colour that new text gets now, if a revision is on. */
export const activeRevision = (p?: Production): ScriptRevision | undefined => (p?.revising ? p.revisions?.at(-1) : undefined);

/** A, B, … Z, AA, AB… for inserted scenes and pages. */
export function letters(n: number): string {
  let s = "";
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

export type SceneEntry = { id: string; label: string } | { omitted: true; label: string };

/**
 * Scene numbers. Without a lock: 1, 2, 3… With one: locked scenes keep their number, a new scene takes
 * the number before it plus a letter (12A, 12B; before scene 1: A1), a removed scene stays as OMITTED.
 */
export function sceneNumbers(ids: string[], lock?: ScriptLock): SceneEntry[] {
  if (!lock) return ids.map((id, i) => ({ id, label: String(i + 1) }));
  const number = new Map(lock.scenes.map((id, i) => [id, i + 1]));
  const out: SceneEntry[] = [];
  let last = 0; // the last locked number placed
  let extra = 0;
  const omitUpTo = (n: number) => {
    for (let k = last + 1; k < n; k++) if (!ids.includes(lock.scenes[k - 1])) out.push({ omitted: true, label: String(k) });
  };
  for (const id of ids) {
    const n = number.get(id);
    if (n !== undefined && n > last) {
      omitUpTo(n);
      out.push({ id, label: String(n) });
      last = n;
      extra = 0;
    } else {
      out.push({ id, label: last === 0 ? `${letters(extra)}1` : `${last}${letters(extra)}` });
      extra++;
    }
  }
  omitUpTo(lock.scenes.length + 1);
  return out;
}

/** Which locked page a paragraph belongs to, keeping order: new or moved text stays with what precedes it. */
export function anchorPages(pids: (string | undefined)[], lock: ScriptLock): number[] {
  const where = new Map<string, number>();
  lock.pages.forEach((p, i) => p.pids.forEach((pid) => where.set(pid, i)));
  let current = 0;
  return pids.map((pid) => {
    const i = pid ? where.get(pid) : undefined;
    if (i !== undefined && i >= current) current = i;
    return current;
  });
}
