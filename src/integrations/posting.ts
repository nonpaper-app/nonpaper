import { netFetch } from "../desktop/http";
import { HttpError } from "../ai/research";

/**
 * Sharing the writer's own words (an excerpt, an announcement) on their blog or social account.
 * Blogs get a draft, never a published post: the writer publishes it from their site. Mastodon and
 * Bluesky post at once, so the panel asks to confirm first. The AI never writes these texts.
 * Desktop calls go through the app's HTTP plugin, as WordPress and Ghost rarely allow browser calls.
 */

export type Destination = "wordpress" | "ghost" | "mastodon" | "bluesky";
export const manualLinks = { medium: "https://medium.com/new-story", substack: "https://substack.com/home" } as const;

export interface PostingSettings {
  /** https://example.com — the site's address. */
  wordpressSite: string;
  wordpressUser: string;
  ghostSite: string;
  /** https://mastodon.social */
  mastodonInstance: string;
  /** name.bsky.social */
  blueskyHandle: string;
}

export const postingDefault: PostingSettings = { wordpressSite: "", wordpressUser: "", ghostSite: "", mastodonInstance: "", blueskyHandle: "" };

/** How long a post can be, where there is a limit (Bluesky counts graphemes). */
export const postLimit: Partial<Record<Destination, number>> = { mastodon: 500, bluesky: 300 };

export const graphemes = (s: string) => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)].length;

export interface Post {
  title: string;
  /** Plain text; blank lines separate paragraphs. */
  text: string;
  language: string;
}

export interface Posted {
  /** Where to see it (the draft's editor for blogs). */
  url?: string;
  draft: boolean;
}

const site = (u: string) => u.trim().replace(/\/+$/, "");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const toHtml = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("\n");

async function send(url: string, init: RequestInit): Promise<any> {
  const r = await netFetch(url, init);
  if (!r.ok) throw new HttpError(r.status, await r.text());
  return r.status === 204 ? {} : r.json();
}

export class MissingSetup extends Error {}

/** WordPress: a draft through the REST API, with an application password (Users › Profile). */
async function toWordPress(p: Post, s: PostingSettings, secret: string): Promise<Posted> {
  if (!s.wordpressSite.trim() || !s.wordpressUser.trim() || !secret) throw new MissingSetup();
  const auth = btoa(unescape(encodeURIComponent(`${s.wordpressUser.trim()}:${secret.replace(/\s+/g, "")}`)));
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Basic ${auth}` },
    credentials: "omit",
    body: JSON.stringify({ title: p.title, content: toHtml(p.text), status: "draft" }),
  };
  let data: any;
  try {
    data = await send(`${site(s.wordpressSite)}/wp-json/wp/v2/posts`, init);
  } catch (e) {
    // WordPress sites using plain permalinks expose the REST API through rest_route instead.
    if (!(e instanceof HttpError) || e.status !== 404) throw e;
    data = await send(`${site(s.wordpressSite)}/?rest_route=${encodeURIComponent("/wp/v2/posts")}`, init);
  }
  return { draft: true, url: data.id ? `${site(s.wordpressSite)}/wp-admin/post.php?post=${data.id}&action=edit` : data.link };
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const hexBytes = (hex: string) => new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));

/** The short-lived token Ghost's Admin API asks for: HS256, signed with the hex secret of the Admin API key. */
export async function ghostToken(adminKey: string, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const [id, secret] = adminKey.trim().split(":");
  if (!id || !secret) throw new MissingSetup();
  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT", kid: id })));
  const payload = b64url(enc.encode(JSON.stringify({ iat: now, exp: now + 300, aud: "/admin/" })));
  const key = await crypto.subtle.importKey("raw", hexBytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${header}.${payload}`)));
  return `${header}.${payload}.${b64url(sig)}`;
}

/** Ghost: a draft through the Admin API, with a custom integration's Admin API key (Settings › Integrations). */
async function toGhost(p: Post, s: PostingSettings, adminKey: string): Promise<Posted> {
  if (!s.ghostSite.trim() || !adminKey) throw new MissingSetup();
  const data = await send(`${site(s.ghostSite)}/ghost/api/admin/posts/?source=html`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Ghost ${await ghostToken(adminKey)}`, "Accept-Version": "v5.0" },
    body: JSON.stringify({ posts: [{ title: p.title, html: toHtml(p.text), status: "draft" }] }),
  });
  const id = data.posts?.[0]?.id;
  return { draft: true, url: id ? `${site(s.ghostSite)}/ghost/#/editor/post/${id}` : undefined };
}

/** Mastodon: a public post, with an access token from Preferences › Development (scope write:statuses). */
async function toMastodon(p: Post, s: PostingSettings, token: string): Promise<Posted> {
  if (!s.mastodonInstance.trim() || !token) throw new MissingSetup();
  const data = await send(`${site(s.mastodonInstance)}/api/v1/statuses`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ status: p.text.trim(), visibility: "public", language: p.language.slice(0, 2) }),
  });
  return { draft: false, url: data.url };
}

/** Links in a Bluesky post must be marked as facets, with UTF-8 byte offsets. */
export function linkFacets(text: string) {
  const enc = new TextEncoder();
  return [...text.matchAll(/https?:\/\/[^\s)]+[^\s).,;:!?»”']/g)].map((m) => {
    const start = enc.encode(text.slice(0, m.index)).length;
    return { index: { byteStart: start, byteEnd: start + enc.encode(m[0]).length }, features: [{ $type: "app.bsky.richtext.facet#link", uri: m[0] }] };
  });
}

/** Bluesky: a post through the AT Protocol, with an app password (Settings › Privacy and security › App passwords). */
async function toBluesky(p: Post, s: PostingSettings, appPassword: string): Promise<Posted> {
  const handle = s.blueskyHandle.trim().replace(/^@/, "");
  if (!handle || !appPassword) throw new MissingSetup();
  const pds = "https://bsky.social";
  const session = await send(`${pds}/xrpc/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: handle, password: appPassword.trim() }),
  });
  const text = p.text.trim();
  const facets = linkFacets(text);
  const data = await send(`${pds}/xrpc/com.atproto.repo.createRecord`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.accessJwt}` },
    body: JSON.stringify({
      repo: session.did,
      collection: "app.bsky.feed.post",
      record: { $type: "app.bsky.feed.post", text, createdAt: new Date().toISOString(), langs: [p.language.slice(0, 2)], ...(facets.length && { facets }) },
    }),
  });
  const rkey = String(data.uri ?? "").split("/").pop();
  return { draft: false, url: rkey ? `https://bsky.app/profile/${handle}/post/${rkey}` : undefined };
}

export function share(to: Destination, p: Post, s: PostingSettings, secret: string | undefined): Promise<Posted> {
  const key = secret?.trim() ?? "";
  if (to === "wordpress") return toWordPress(p, s, key);
  if (to === "ghost") return toGhost(p, s, key);
  if (to === "mastodon") return toMastodon(p, s, key);
  return toBluesky(p, s, key);
}

/** Which destinations have what they need. */
export const readyDestinations = (s: PostingSettings, keys: Record<string, string | undefined>): Destination[] =>
  (
    [
      ["wordpress", s.wordpressSite && s.wordpressUser],
      ["ghost", s.ghostSite],
      ["mastodon", s.mastodonInstance],
      ["bluesky", s.blueskyHandle],
    ] as const
  )
    .filter(([d, ok]) => ok && keys[d]?.trim())
    .map(([d]) => d);
