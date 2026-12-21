/**
 * Local Ollama, managed by click: find it, download and remove models, test them.
 * Ollama accepts browser requests if the origin is localhost (the default).
 * In the desktop version the engine will be bundled (llama.cpp) and this step will go away.
 */

export interface LocalModel {
  name: string;
  size: number;
}

export interface CatalogEntry {
  name: string;
  /** i18n key for the human-readable name. */
  label: string;
  hint: string;
  approxGb: number;
  tasks: LocalTask[];
  light?: boolean;
}

export type LocalTask = "proof" | "advisor" | "pdf" | "storyboard";
export const localTasks: LocalTask[] = ["proof", "advisor", "pdf", "storyboard"];

/**
 * Recommended models. To be verified on Italian before release:
 * the names come from late-2026 guides and may change.
 */
export const catalog: CatalogEntry[] = [
  { name: "gemma4:12b", label: "writer", hint: "writerHint", approxGb: 7.7, tasks: ["proof", "advisor", "pdf", "storyboard"] },
  { name: "gemma4:e4b", label: "light", hint: "lightHint", approxGb: 3.3, tasks: ["proof", "advisor", "pdf", "storyboard"], light: true },
];

const trim = (url: string) => url.replace(/\/+$/, "");

export async function ollamaVersion(url: string): Promise<string | null> {
  try {
    const r = await fetch(`${trim(url)}/api/version`, { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return null;
    return ((await r.json()) as { version: string }).version;
  } catch {
    return null;
  }
}

export async function ollamaModels(url: string): Promise<LocalModel[]> {
  const r = await fetch(`${trim(url)}/api/tags`);
  const data = (await r.json()) as { models: { name: string; size: number }[] };
  return data.models.map((m) => ({ name: m.name, size: m.size }));
}

export async function ollamaRemove(url: string, name: string) {
  await fetch(`${trim(url)}/api/delete`, { method: "DELETE", body: JSON.stringify({ model: name }) });
}

export async function ollamaGenerate(
  url: string,
  model: string,
  prompt: string,
  signal?: AbortSignal,
  /** `format`: a JSON schema the answer must follow (Ollama structured outputs). */
  opts: { format?: object; temperature?: number; numCtx?: number; numPredict?: number } = {},
) {
  const r = await fetch(`${trim(url)}/api/generate`, {
    method: "POST",
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      think: false,
      ...(opts.format ? { format: opts.format } : {}),
      options: {
        temperature: opts.temperature ?? 0.1,
        ...(opts.numCtx ? { num_ctx: opts.numCtx } : {}),
        ...(opts.numPredict ? { num_predict: opts.numPredict } : {}),
      },
    }),
    signal,
  });
  if (!r.ok) throw new Error(await r.text());
  return ((await r.json()) as { response: string }).response.trim();
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** A chat answer streamed word by word, so a long comment starts appearing at once. Returns the whole text. */
export async function ollamaChat(
  url: string,
  model: string,
  messages: ChatMessage[],
  onText: (soFar: string) => void,
  signal?: AbortSignal,
  opts: { temperature?: number; numCtx?: number } = {},
) {
  const r = await fetch(`${trim(url)}/api/chat`, {
    method: "POST",
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      think: false,
      options: { temperature: opts.temperature ?? 0.4, ...(opts.numCtx ? { num_ctx: opts.numCtx } : {}) },
    }),
    signal,
  });
  if (!r.ok || !r.body) throw new Error(await r.text());
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const ev = JSON.parse(line) as { message?: { content?: string }; error?: string };
      if (ev.error) throw new Error(ev.error);
      if (ev.message?.content) {
        text += ev.message.content;
        onText(text);
      }
    }
  }
  return text.trim();
}

/* ---------- Downloads: they live outside components, so closing Settings doesn't interrupt them. ---------- */

export interface Pull {
  done: number;
  total: number;
  status: string;
  error?: string;
  controller: AbortController;
}

const pulls = new Map<string, Pull>();
const listeners = new Set<() => void>();
let snapshot: ReadonlyMap<string, Pull> = new Map();
const emit = () => {
  snapshot = new Map(pulls);
  listeners.forEach((l) => l());
};

export const pullStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => snapshot,
};

export async function ollamaPull(url: string, name: string, onDone: () => void) {
  const controller = new AbortController();
  pulls.set(name, { done: 0, total: 0, status: "", controller });
  emit();
  const layers = new Map<string, { total: number; done: number }>();
  try {
    const r = await fetch(`${trim(url)}/api/pull`, {
      method: "POST",
      body: JSON.stringify({ model: name, stream: true }),
      signal: controller.signal,
    });
    if (!r.ok || !r.body) throw new Error(await r.text());
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const ev = JSON.parse(line) as { status?: string; digest?: string; total?: number; completed?: number; error?: string };
        if (ev.error) throw new Error(ev.error);
        if (ev.digest && ev.total) layers.set(ev.digest, { total: ev.total, done: ev.completed ?? 0 });
        const total = [...layers.values()].reduce((n, l) => n + l.total, 0);
        const doneBytes = [...layers.values()].reduce((n, l) => n + l.done, 0);
        pulls.set(name, { done: doneBytes, total, status: ev.status ?? "", controller });
        emit();
      }
    }
    pulls.delete(name);
    emit();
    onDone();
  } catch (e) {
    if (controller.signal.aborted) pulls.delete(name);
    else pulls.set(name, { done: 0, total: 0, status: "", controller, error: e instanceof Error ? e.message : String(e) });
    emit();
  }
}
