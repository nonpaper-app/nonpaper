import { catalog, ollamaModels, type LocalTask } from "./ollama";

/**
 * Which local model does a job: the one chosen in Settings → Local AI, otherwise the best installed one for that job.
 * Returns null when Ollama is not running or has no model: the caller then explains how to set it up.
 */
export async function localModelFor(ollamaUrl: string, assigned: string | undefined, task: LocalTask): Promise<string | null> {
  let installed: string[];
  try {
    installed = (await ollamaModels(ollamaUrl)).map((m) => m.name);
  } catch {
    return null;
  }
  if (assigned && installed.includes(assigned)) return assigned;
  const fit = catalog.find((c) => c.tasks.includes(task) && !c.light && installed.includes(c.name))
    ?? catalog.find((c) => c.tasks.includes(task) && installed.includes(c.name));
  return fit?.name ?? installed[0] ?? null;
}

/** Reads the outermost JSON object of a model's answer: some models wrap it in a code fence or a sentence. */
export function parseJson(answer: string): unknown {
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  try {
    return JSON.parse(start >= 0 && end > start ? answer.slice(start, end + 1) : answer);
  } catch {
    return null;
  }
}

/** The language the AI writes its notes in: the interface's, so the writer reads them in their own language. */
export const languageName = (lang: string) => (lang.startsWith("it") ? "Italian" : "English");

export class NoLocalModelError extends Error {
  constructor() {
    super("no local model");
  }
}
