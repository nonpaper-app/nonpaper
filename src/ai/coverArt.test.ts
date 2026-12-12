import { afterEach, describe, expect, it, vi } from "vitest";
import { artPrompt, findImage, makeArt } from "./coverArt";

const png = btoa("x".repeat(200));

afterEach(() => vi.unstubAllGlobals());

describe("cover art", () => {
  it("always asks for a picture without lettering", () => {
    expect(artPrompt("un faro")).toMatch(/Do not draw any text, letters/);
  });

  it("finds the image in an answer of unknown shape", () => {
    expect(findImage({ outputs: [{ type: "text", text: "ok" }, { type: "image", mime_type: "image/png", data: png }] })).toEqual({ b64: png, type: "image/png" });
    expect(findImage({ outputs: [{ type: "text", data: "short" }] })).toBeNull();
  });

  it("asks OpenAI for a portrait image with the writer's key", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: [{ b64_json: png }] })));
    vi.stubGlobal("fetch", fetch);
    const art = await makeArt({ provider: "openai", description: "un faro", key: "sk-test" });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/images/generations");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer sk-test");
    expect(JSON.parse(init.body as string)).toMatchObject({ size: "1024x1536", n: 1 });
    expect(art.blob.type).toBe("image/png");
  });

  it("uses a local Automatic1111 server without a key", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ images: [png] })));
    vi.stubGlobal("fetch", fetch);
    const art = await makeArt({ provider: "local", description: "un faro", url: "http://127.0.0.1:7860/" });
    expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe("http://127.0.0.1:7860/sdapi/v1/txt2img");
    expect(art.by).toBe("local");
  });

  it("makes reference pictures in landscape, still without lettering", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ images: [png] })));
    vi.stubGlobal("fetch", fetch);
    await makeArt({ provider: "local", description: "Trieste, molo, 1923", purpose: "reference" });
    const body = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.width).toBeGreaterThan(body.height);
    expect(body.prompt).toContain("Reference picture");
    expect(body.prompt).toContain("Do not draw any text");
  });

  it("refuses to call a paid service without a key", async () => {
    await expect(makeArt({ provider: "openai", description: "un faro" })).rejects.toThrow("missing key");
  });
});
