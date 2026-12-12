import Anthropic from "@anthropic-ai/sdk";
import { ollamaGenerate } from "./ollama";
import { languageName } from "./local";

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

async function postJson(url: string, body: unknown, headers: Record<string, string>, signal?: AbortSignal) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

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

async function askGemini(question: string, key: string, model: string, lang: string, signal?: AbortSignal): Promise<ResearchAnswer> {
  const data = await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      systemInstruction: { parts: [{ text: researchSystem(lang) }] },
      contents: [{ role: "user", parts: [{ text: question }] }],
      tools: [{ google_search: {} }],
    },
    { "x-goog-api-key": key },
    signal,
  );
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  const chunks = (cand?.groundingMetadata?.groundingChunks ?? []) as { web?: { uri: string; title?: string } }[];
  return { text: text.trim(), sources: uniq(chunks.flatMap((c) => (c.web ? [{ title: c.web.title ?? hostTitle(c.web.uri), url: c.web.uri }] : []))), by: model };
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

export interface AskOptions {
  keys: Record<string, string>;
  models: Record<string, string>;
  lang: string;
  ollamaUrl: string;
  /** The local model, already resolved. */
  localModel?: string | null;
  signal?: AbortSignal;
}

export async function askAgent(agent: string, question: string, o: AskOptions): Promise<ResearchAnswer> {
  if (agent === "ollama") {
    if (!o.localModel) throw new MissingKeyError();
    const text = await ollamaGenerate(o.ollamaUrl, o.localModel, `${researchSystem(o.lang)}\nYou cannot browse the web: say so when the answer needs checking.\n\nQuestion: ${question}`, o.signal, { temperature: 0.2 });
    return { text, sources: [], by: o.localModel };
  }
  const key = o.keys[agent]?.trim();
  if (!key) throw new MissingKeyError();
  const model = o.models[agent]?.trim() || defaultAgentModels[agent];
  if (agent === "claude") return askClaude(question, key, model, o.lang, o.signal);
  if (agent === "gemini") return askGemini(question, key, model, o.lang, o.signal);
  if (agent === "gpt") return askOpenAi(question, key, model, o.lang, o.signal);
  if (agent in openAiCompatible) return askCompatible(agent, question, key, model, o.lang, o.signal);
  throw new Error(`unknown agent ${agent}`);
}
