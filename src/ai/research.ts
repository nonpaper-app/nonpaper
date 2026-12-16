import Anthropic from "@anthropic-ai/sdk";
import { ollamaGenerate } from "./ollama";
import { languageName } from "./local";
import { netFetch } from "../desktop/http";
import { isDesktop } from "../desktop/tauriFs";

/**
 * The researcher: one question, several agents, answers side by side with their sources.
 * Every call uses the writer's own key (BYOK) and goes straight from this computer to the provider.
 * Nothing it says goes into the manuscript: an answer can only be saved as a research note.
 */

export interface Source {
  title: string;
  url: string;
}

export interface ResearchAnswer {
  text: string;
  sources: Source[];
  /** The model that answered. */
  by: string;
  /** Answered without web search (e.g. Gemini's free tier has no search quota): to check before trusting. */
  unverified?: boolean;
}

/** Default models, editable in Settings → AI agents. Names change often: the writer can always type a newer one. */
export const defaultAgentModels: Record<string, string> = {
  perplexity: "sonar",
  claude: "claude-opus-5-5",
  gemini: "gemini-flash-latest",
  gpt: "gpt-5-mini",
  deepseek: "deepseek-chat",
  qwen: "qwen-plus",
  kimi: "kimi-latest",
  github: "openai/gpt-4.1",
  openrouter: "qwen/qwen3.5-9b",
  custom: "",
};

const openAiCompatible: Record<string, string> = {
  perplexity: "https://api.perplexity.ai/chat/completions",
  deepseek: "https://api.deepseek.com/chat/completions",
  qwen: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
  kimi: "https://api.moonshot.ai/v1/chat/completions",
};

export const researchSystem = (lang: string) =>
  `You are a research assistant for a novelist doing factual and historical research.
Answer in ${languageName(lang)}, in at most 120 words, plain prose.
Say clearly what is certain and what is not; when you do not know, say so.
Prefer reputable and primary sources and cite them.
Never write fiction, scenes, dialogue or text for the novel.`;

/** The service refuses calls from a web page (no CORS headers): it works only in the desktop app. */
export class DesktopOnlyError extends Error {
  constructor() {
    super("desktop only");
  }
}

/** Research agents that the browser cannot reach. */
export const desktopOnlyAgents = new Set(["github"]);

export class MissingKeyError extends Error {
  constructor() {
    super("missing key");
  }
}

const hostTitle = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const uniq = (sources: Source[]) => sources.filter((s, i) => s.url && sources.findIndex((x) => x.url === s.url) === i).slice(0, 8);

export class HttpError extends Error {
  constructor(
    readonly status: number,
    body: string,
  ) {
    super(`${status} ${body.slice(0, 200)}`);
  }
}

type Send = (url: string, init?: RequestInit) => Promise<Response>;

async function postJson(url: string, body: unknown, headers: Record<string, string>, signal?: AbortSignal, send: Send = (u, i) => fetch(u, i)) {
  const r = await send(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  if (!r.ok) throw new HttpError(r.status, await r.text());
  return r.json();
}

/**
 * Where Gemini goes when its daily quota runs out (HTTP 429), if the writer allows it.
 * On the free tier Flash allows only about 20 requests a day, Flash-Lite far more: a lighter answer beats none.
 * See docs/features/ai.md, "Gemini's free tier".
 */
export const GEMINI_FALLBACK = "gemini-flash-lite-latest";

async function askClaude(question: string, key: string, model: string, lang: string, signal?: AbortSignal): Promise<ResearchAnswer> {
  // The writer's own key, used from their own computer: that is what the browser flag is for.
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  const params = {
    model,
    max_tokens: 4000,
    output_config: { effort: "low" as const },
    system: researchSystem(lang),
    tools: [{ type: "web_search_20260209" as const, name: "web_search" as const, max_uses: 3 }],
    // A refused request is retried on a fallback model chosen by the API, instead of returning nothing.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default" as const,
  };
  let messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: question }];
  let response = await client.beta.messages.create({ ...params, messages }, { signal });
  // A long web search can pause the turn: send it back to let it finish.
  for (let i = 0; response.stop_reason === "pause_turn" && i < 2; i++) {
    messages = [...messages, { role: "assistant", content: response.content }];
    response = await client.beta.messages.create({ ...params, messages }, { signal });
  }
  if (response.stop_reason === "refusal") throw new Error("refusal");
  let text = "";
  const sources: Source[] = [];
  for (const block of response.content) {
    if (block.type !== "text") continue;
    text += block.text;
    for (const c of block.citations ?? []) if (c.type === "web_search_result_location") sources.push({ title: c.title ?? hostTitle(c.url), url: c.url });
  }
  return { text: text.trim(), sources: uniq(sources), by: response.model };
}

async function askGemini(question: string, key: string, model: string, lang: string, signal?: AbortSignal, search = true): Promise<ResearchAnswer> {
  const system = search ? researchSystem(lang) : `${researchSystem(lang)}\nYou cannot search the web now: answer from what you know and say what needs checking.`;
  const data = await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: question }] }],
      ...(search ? { tools: [{ google_search: {} }] } : {}),
    },
    { "x-goog-api-key": key },
    signal,
  );
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  const chunks = (cand?.groundingMetadata?.groundingChunks ?? []) as { web?: { uri: string; title?: string } }[];
  return {
    text: text.trim(),
    sources: uniq(chunks.flatMap((c) => (c.web ? [{ title: c.web.title ?? hostTitle(c.web.uri), url: c.web.uri }] : []))),
    by: model,
    ...(search ? {} : { unverified: true }),
  };
}

const isQuota = (e: unknown) => e instanceof HttpError && e.status === 429;

/**
 * Gemini, step by step when the quota runs out (HTTP 429):
 * 1. the chosen model with Google Search, which gives sources;
 * 2. the same model without search: on the free tier search grounding has no quota of its own, plain answers do;
 * 3. if the writer allows it, Flash-Lite without search, which has far more free requests.
 * Each step is a lesser answer, and says so: no sources, marked as not checked on the web.
 */
async function askGeminiChain(question: string, key: string, model: string, o: AskOptions): Promise<ResearchAnswer> {
  try {
    return await askGemini(question, key, model, o.lang, o.signal);
  } catch (e) {
    if (!isQuota(e)) throw e;
  }
  try {
    return await askGemini(question, key, model, o.lang, o.signal, false);
  } catch (e) {
    if (!isQuota(e) || !o.geminiFallback || model === GEMINI_FALLBACK) throw e;
  }
  return askGemini(question, key, GEMINI_FALLBACK, o.lang, o.signal, false);
}

/** What went wrong, in words the writer can act on. Never the provider's raw error. */
export type ResearchErrorKind = "missing-key" | "quota" | "key" | "model" | "network" | "server" | "desktop" | "other";

export function errorKind(e: unknown): ResearchErrorKind {
  if (e instanceof MissingKeyError) return "missing-key";
  if (e instanceof DesktopOnlyError) return "desktop";
  if (e instanceof DOMException && e.name === "AbortError") return "other";
  // fetch rejects with a TypeError when the network or CORS blocks the call.
  if (e instanceof TypeError) return "network";
  const status = e instanceof HttpError ? e.status : typeof (e as { status?: unknown })?.status === "number" ? (e as { status: number }).status : 0;
  if (status === 429) return "quota";
  if (status === 401 || status === 403) return "key";
  if (status === 400 && /api[_ ]?key/i.test(String((e as Error).message))) return "key";
  if (status === 404) return "model";
  if ((status === 400 || status === 422) && /unknown[_ ]model|model.{0,40}(not (found|supported|available)|does not exist)/i.test(String((e as Error).message))) return "model";
  if (status >= 500) return "server";
  return "other";
}

async function askOpenAi(question: string, key: string, model: string, lang: string, signal?: AbortSignal): Promise<ResearchAnswer> {
  const data = await postJson(
    "https://api.openai.com/v1/responses",
    { model, instructions: researchSystem(lang), input: question, tools: [{ type: "web_search" }] },
    { authorization: `Bearer ${key}` },
    signal,
  );
  let text = "";
  const sources: Source[] = [];
  for (const item of data.output ?? []) {
    if (item.type !== "message") continue;
    for (const c of item.content ?? []) {
      if (c.type !== "output_text") continue;
      text += c.text;
      for (const a of c.annotations ?? []) if (a.type === "url_citation") sources.push({ title: a.title || hostTitle(a.url), url: a.url });
    }
  }
  return { text: text.trim(), sources: uniq(sources), by: data.model ?? model };
}

async function askCompatible(agent: string, question: string, key: string, model: string, lang: string, signal?: AbortSignal): Promise<ResearchAnswer> {
  const data = await postJson(
    openAiCompatible[agent],
    { model, messages: [{ role: "system", content: researchSystem(lang) }, { role: "user", content: question }] },
    { authorization: `Bearer ${key}` },
    signal,
  );
  const text: string = data.choices?.[0]?.message?.content ?? "";
  // Perplexity lists its sources next to the answer.
  const results = (data.search_results ?? []) as { title?: string; url: string }[];
  const citations = (data.citations ?? []) as string[];
  const sources = results.length ? results.map((r) => ({ title: r.title || hostTitle(r.url), url: r.url })) : citations.map((u) => ({ title: hostTitle(u), url: u }));
  // Perplexity marks citations in the text as [1], [2]: the sources are listed below, so the numbers go.
  return { text: text.replace(/\[\d+\]/g, "").trim(), sources: uniq(sources), by: data.model ?? model };
}

/**
 * GitHub Models: free and rate-limited for any GitHub account (higher limits with a Copilot plan),
 * OpenAI chat API, a fine-grained token with "Models: read". It sends no CORS headers, so a web page
 * cannot call it: the desktop app sends the request from its own process.
 */
export const GITHUB_MODELS_URL = "https://models.github.ai/inference";
export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const githubHeaders = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };

/** Any server that speaks the OpenAI chat API: LM Studio, llama.cpp, vLLM, a provider not listed here. No web search. */
async function askCustom(
  question: string,
  url: string,
  key: string,
  model: string,
  lang: string,
  signal?: AbortSignal,
  extra: { headers?: Record<string, string>; send?: Send } = {},
): Promise<ResearchAnswer> {
  const base = url.trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
  const data = await postJson(
    `${base}/chat/completions`,
    { model, messages: [{ role: "system", content: `${researchSystem(lang)}\nYou cannot browse the web: say so when the answer needs checking.` }, { role: "user", content: question }] },
    { ...(key ? { authorization: `Bearer ${key}` } : {}), ...extra.headers },
    signal,
    extra.send,
  );
  return { text: String(data.choices?.[0]?.message?.content ?? "").trim(), sources: [], by: data.model ?? model, unverified: true };
}

export interface AskOptions {
  keys: Record<string, string>;
  models: Record<string, string>;
  lang: string;
  ollamaUrl: string;
  /** When Gemini is out of quota, ask Flash-Lite instead. Off unless the writer turns it on. */
  geminiFallback?: boolean;
  /** Base URL of the "OpenAI-compatible server" agent, e.g. http://localhost:1234/v1 (LM Studio). */
  customUrl?: string;
  /** The local model, already resolved. */
  localModel?: string | null;
  signal?: AbortSignal;
}

async function askOpenRouter(question: string, key: string, model: string, lang: string, signal?: AbortSignal): Promise<ResearchAnswer> {
  const data = await postJson(
    OPENROUTER_URL,
    {
      model,
      messages: [
        { role: "system", content: `${researchSystem(lang)}\nYou cannot browse the web: say so when the answer needs checking.` },
        { role: "user", content: question },
      ],
      max_tokens: 512,
      provider: { sort: "price", max_price: { prompt: 0.25, completion: 0.5 } },
    },
    { authorization: `Bearer ${key}`, "http-referer": "https://nonpaper-app.github.io/nonpaper/", "x-openrouter-title": "Nonpaper" },
    signal,
  );
  return {
    text: String(data.choices?.[0]?.message?.content ?? "").trim(),
    sources: [],
    by: data.model ?? model,
    unverified: true,
  };
}

export async function askAgent(agent: string, question: string, o: AskOptions): Promise<ResearchAnswer> {
  if (agent === "ollama") {
    if (!o.localModel) throw new MissingKeyError();
    const text = await ollamaGenerate(o.ollamaUrl, o.localModel, `${researchSystem(o.lang)}\nYou cannot browse the web: say so when the answer needs checking.\n\nQuestion: ${question}`, o.signal, { temperature: 0.2 });
    return { text, sources: [], by: o.localModel };
  }
  if (agent === "custom") {
    const model = o.models.custom?.trim();
    if (!o.customUrl?.trim() || !model) throw new MissingKeyError();
    return askCustom(question, o.customUrl, o.keys.custom?.trim() ?? "", model, o.lang, o.signal);
  }
  if (desktopOnlyAgents.has(agent) && !isDesktop()) throw new DesktopOnlyError();
  const key = o.keys[agent]?.trim();
  if (!key) throw new MissingKeyError();
  const model = o.models[agent]?.trim() || defaultAgentModels[agent];
  if (agent === "claude") return askClaude(question, key, model, o.lang, o.signal);
  if (agent === "gemini") return askGeminiChain(question, key, model, o);
  if (agent === "gpt") return askOpenAi(question, key, model, o.lang, o.signal);
  if (agent === "github") return askCustom(question, GITHUB_MODELS_URL, key, model, o.lang, o.signal, { headers: githubHeaders, send: netFetch });
  if (agent === "openrouter") return askOpenRouter(question, key, model, o.lang, o.signal);
  if (agent in openAiCompatible) return askCompatible(agent, question, key, model, o.lang, o.signal);
  throw new Error(`unknown agent ${agent}`);
}
