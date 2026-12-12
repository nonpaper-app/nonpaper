import { afterEach, describe, expect, it, vi } from "vitest";
import { searchZotero, toItem, ZoteroUnavailable, zoteroDefault } from "./zotero";

afterEach(() => vi.unstubAllGlobals());

const raw = [
  {
    key: "AB12",
    data: { itemType: "book", title: "Trieste nel Novecento", date: "1998", creators: [{ firstName: "Anna", lastName: "Rossi" }], abstractNote: "Storia della città." },
    citation: "<span>(Rossi 1998)</span>",
    bib: '<div class="csl-entry">Rossi, Anna. <i>Trieste nel Novecento</i>. 1998.</div>',
  },
  { key: "N1", data: { itemType: "note" } },
];

describe("Zotero", () => {
  it("reads the local library with no key, and keeps references only", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(raw)));
    vi.stubGlobal("fetch", fetch);
    const items = await searchZotero("trieste", zoteroDefault, undefined);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.startsWith("http://localhost:23119/api/users/0/items?")).toBe(true);
    expect(new URL(url).searchParams.get("include")).toBe("data,citation,bib");
    expect(init.headers).not.toHaveProperty("Zotero-API-Key");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: "Trieste nel Novecento", creators: "Anna Rossi", citation: "(Rossi 1998)", bib: "Rossi, Anna. Trieste nel Novecento. 1998." });
  });

  it("uses the key and user id for zotero.org", async () => {
    const fetch = vi.fn(async () => new Response("[]"));
    vi.stubGlobal("fetch", fetch);
    await searchZotero("x", { source: "web", userId: "123", style: "apa" }, "secret");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.startsWith("https://api.zotero.org/users/123/items?")).toBe(true);
    expect((init.headers as Record<string, string>)["Zotero-API-Key"]).toBe("secret");
    await expect(searchZotero("x", { source: "web", userId: "", style: "apa" }, "secret")).rejects.toBeInstanceOf(ZoteroUnavailable);
  });

  it("says when Zotero is closed or does not allow other programs", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(searchZotero("x", zoteroDefault, undefined)).rejects.toThrow("offline");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 403 })));
    await expect(searchZotero("x", zoteroDefault, undefined)).rejects.toThrow("forbidden");
  });

  it("shortens long author lists", () => {
    const it4 = toItem({ key: "k", data: { title: "T", creators: [{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }] } });
    expect(it4?.creators).toBe("A, B, C et al.");
  });
});
