/** Counts the standards ask for on title pages. */

/** Characters with spaces, as Italian publishers count them. */
export const countChars = (texts: string[]) => texts.reduce((n, t) => n + t.length, 0);
/** A cartella editoriale is 1800 characters. */
export const cartelle = (chars: number) => chars / 1800;

/** Standard Manuscript Format rounds the word count: to the hundred, then to the thousand… */
export function roundedWords(words: number): number {
  if (words < 1000) return Math.max(100, Math.round(words / 100) * 100);
  if (words < 10000) return Math.round(words / 500) * 500;
  if (words < 25000) return Math.round(words / 1000) * 1000;
  return Math.round(words / 5000) * 5000;
}
