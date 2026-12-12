import { afterEach, describe, expect, it, vi } from "vitest";
import { GEMINI_FALLBACK, HttpError, MissingKeyError, askAgent, errorKind } from "./research";

const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const quota = () => new Response('{"error":{"status":"RESOURCE_EXHAUSTED"}}', { status: 429 });
const opts = (geminiFallback: boolean) => ({ keys: { gemini: "k" }, models: {}, lang: "it", ollamaUrl: "", geminiFallback });
const body = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

afterEach(() => vi.unstubAllGlobals());

describe("Gemini when the quota runs out", () => {
  it("answers without web search, marked as unverified", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(quota()).mockResolvedValueOnce(ok("risposta"));
    vi.stubGlobal("fetch", fetch);
    const answer = await askAgent("gemini", "domanda", opts(false));
    expect(answer.unverified).toBe(true);
    expect(body(fetch.mock.calls[0]).tools).toBeDefined();
    expect(body(fetch.mock.calls[1]).tools).toBeUndefined();
  });

  it("then asks Flash-Lite, only if the writer allows it", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(quota()).mockResolvedValueOnce(quota()).mockResolvedValueOnce(ok("risposta"));
    vi.stubGlobal("fetch", fetch);
    const answer = await askAgent("gemini", "domanda", opts(true));
    expect(answer.by).toBe(GEMINI_FALLBACK);
    expect(fetch.mock.calls[2][0]).toContain(GEMINI_FALLBACK);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(quota()).mockResolvedValueOnce(quota()));
    await expect(askAgent("gemini", "domanda", opts(false))).rejects.toThrow(/429/);
  });

  it("does not hide other errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("bad key", { status: 400 })));
    await expect(askAgent("gemini", "domanda", opts(true))).rejects.toThrow(/400/);
  });
});

describe("errorKind", () => {
  it("turns provider errors into something the writer can act on", () => {
    expect(errorKind(new MissingKeyError())).toBe("missing-key");
    expect(errorKind(new HttpError(429, "{}"))).toBe("quota");
    expect(errorKind(new HttpError(403, "{}"))).toBe("key");
    expect(errorKind(new HttpError(400, "API key not valid"))).toBe("key");
    expect(errorKind(new HttpError(404, "{}"))).toBe("model");
    expect(errorKind(new HttpError(503, "{}"))).toBe("server");
    expect(errorKind(new TypeError("Failed to fetch"))).toBe("network");
    expect(errorKind(Object.assign(new Error("x"), { status: 401 }))).toBe("key");
  });
});

describe("OpenAI-compatible server", () => {
  it("needs an address and a model, not a key, and is marked as unverified", async () => {
    await expect(askAgent("custom", "q", { keys: {}, models: {}, lang: "it", ollamaUrl: "", customUrl: "http://localhost:1234/v1" })).rejects.toBeInstanceOf(MissingKeyError);
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ model: "m", choices: [{ message: { content: "Forse." } }] })));
    vi.stubGlobal("fetch", fetch);
    const a = await askAgent("custom", "q", { keys: {}, models: { custom: "qwen3-8b" }, lang: "it", ollamaUrl: "", customUrl: "http://localhost:1234/v1/" });
    expect(fetch.mock.calls[0][0]).toBe("http://localhost:1234/v1/chat/completions");
    expect((fetch.mock.calls[0][1] as RequestInit).headers).not.toHaveProperty("authorization");
    expect(a.unverified).toBe(true);
  });
});
