import { hyphenateSync as it } from "hyphen/it";
import { hyphenateSync as en } from "hyphen/en-us";
import type { Run } from "./source";

/** Hyphenation points (soft hyphens) from TeX patterns, for the manuscript's language. */
export function hyphenateRuns(runs: Run[], language: string): Run[] {
  const fn = language.startsWith("it") ? it : language.startsWith("en") ? en : null;
  if (!fn) return runs;
  return runs.map((r) => ({ ...r, text: fn(r.text, { minWordLength: 6 }) }));
}
