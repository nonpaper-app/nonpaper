import { afterEach, describe, expect, it, vi } from "vitest";
import { askPdf } from "./pdf";

const options = { lang: "it", ollamaUrl: "http://localhost:11434", model: "local-test", signal: new AbortController().signal };
const pages = ["", "Il traghetto partiva alle sei.", "L'ultimo tram partiva alle nove."];

function localOllama(answer: string, citations: number[]) {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ models: [{ name: "local-test", size: 1 }] }))
    .mockResolvedValueOnce(Response.json({ response: JSON.stringify({ answer, citations }) }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("questions about a PDF", () => {
  it("uses the assigned model and links to the original page despite blank pages", async () => {
    const fetch = localOllama("Alle nove.", [2, 2, 200]);
    const answer = await askPdf("Quando partiva l'ultimo tram?", pages, options);
    expect(fetch.mock.calls[1][0]).toBe("http://localhost:11434/api/generate");
    expect(JSON.parse(fetch.mock.calls[1][1].body).model).toBe("local-test");
    expect(answer).toEqual({ text: "Alle nove.", by: "local-test", sources: [{ id: 2, page: 3, text: pages[2] }] });
  });

  it("does not show an answer whose citations point outside the provided excerpts", async () => {
    localOllama("Alle dieci.", [99]);
    await expect(askPdf("Quando partiva l'ultimo tram?", pages, options)).resolves.toBeNull();
  });
});
