import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ghostToken, linkFacets, MissingSetup, postingDefault, readyDestinations, share, toHtml } from "./posting";

afterEach(() => vi.unstubAllGlobals());
const post = { title: "Il guardiano del faro", text: "Esce il 3 marzo.\n\nPrima riga del libro.", language: "it" };
const calls = (f: ReturnType<typeof vi.fn>) => f.mock.calls as unknown as [string, RequestInit][];

describe("sharing on blogs and social", () => {
  it("makes WordPress drafts, never published posts", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ id: 42, link: "https://blog.example/?p=42" })));
    vi.stubGlobal("fetch", fetch);
    const r = await share("wordpress", post, { ...postingDefault, wordpressSite: "https://blog.example/", wordpressUser: "anna" }, "abcd efgh ijkl");
    const [url, init] = calls(fetch)[0];
    expect(url).toBe("https://blog.example/wp-json/wp/v2/posts");
    expect((init.headers as Record<string, string>).authorization).toBe(`Basic ${btoa("anna:abcdefghijkl")}`);
    expect(JSON.parse(init.body as string)).toEqual({ title: post.title, content: "<p>Esce il 3 marzo.</p>\n<p>Prima riga del libro.</p>", status: "draft" });
    expect(r).toEqual({ draft: true, url: "https://blog.example/wp-admin/post.php?post=42&action=edit" });
  });

  it("falls back to WordPress's REST route when plain permalinks make /wp-json unavailable", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 43, link: "https://blog.example/?p=43" })));
    vi.stubGlobal("fetch", fetch);
    const r = await share("wordpress", post, { ...postingDefault, wordpressSite: "https://blog.example", wordpressUser: "anna" }, "password");
    expect(calls(fetch).map(([url]) => url)).toEqual([
      "https://blog.example/wp-json/wp/v2/posts",
      "https://blog.example/?rest_route=%2Fwp%2Fv2%2Fposts",
    ]);
    expect(r.url).toBe("https://blog.example/wp-admin/post.php?post=43&action=edit");
  });

  it("signs Ghost's Admin API token with the hex secret", async () => {
    const secret = "a1b2c3d4e5f6a7b8a1b2c3d4e5f6a7b8a1b2c3d4e5f6a7b8a1b2c3d4e5f6a7b8";
    const token = await ghostToken(`keyid:${secret}`, 1_700_000_000);
    const [h, p, s] = token.split(".");
    expect(JSON.parse(atob(h.replace(/-/g, "+").replace(/_/g, "/")))).toEqual({ alg: "HS256", typ: "JWT", kid: "keyid" });
    expect(JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/")))).toEqual({ iat: 1_700_000_000, exp: 1_700_000_300, aud: "/admin/" });
    expect(s).toBe(createHmac("sha256", Buffer.from(secret, "hex")).update(`${h}.${p}`).digest("base64url"));
  });

  it("posts to Mastodon and Bluesky, with link facets counted in UTF-8 bytes", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://mastodon.social/@anna/1" })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ accessJwt: "jwt", did: "did:plc:x" })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ uri: "at://did:plc:x/app.bsky.feed.post/3abc" })));
    vi.stubGlobal("fetch", fetch);
    const s = { ...postingDefault, mastodonInstance: "https://mastodon.social", blueskyHandle: "@anna.bsky.social" };
    expect((await share("mastodon", post, s, "tok")).url).toBe("https://mastodon.social/@anna/1");
    expect(JSON.parse(calls(fetch)[0][1].body as string)).toMatchObject({ visibility: "public", language: "it" });
    const r = await share("bluesky", { ...post, text: "Città e faro: https://example.com/libro." }, s, "app-pass");
    const record = JSON.parse(calls(fetch)[2][1].body as string).record;
    expect(record.facets[0].index).toEqual({ byteStart: 15, byteEnd: 40 });
    expect(record.facets[0].features[0].uri).toBe("https://example.com/libro");
    expect(r.url).toBe("https://bsky.app/profile/anna.bsky.social/post/3abc");
  });

  it("needs its setup before calling anyone", async () => {
    await expect(share("ghost", post, postingDefault, "")).rejects.toBeInstanceOf(MissingSetup);
    expect(readyDestinations({ ...postingDefault, mastodonInstance: "https://m.s" }, { mastodon: "t", ghost: "k" })).toEqual(["mastodon"]);
    expect(toHtml("a <b>\nc")).toBe("<p>a &lt;b&gt;<br>c</p>");
    expect(linkFacets("niente link")).toEqual([]);
  });
});
