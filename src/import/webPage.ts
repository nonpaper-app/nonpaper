import { isDesktop } from "../desktop/tauriFs";
import { netFetch } from "../desktop/http";
import { cleanElement, safeLink } from "./sanitize";

/**
 * A web page kept in Materials: a note with its title, address and the day it was saved. The desktop app
 * also reads the page and keeps its text. A browser may not read other sites' pages: there, only the link stays.
 */

export interface WebPage {
  url: string;
  title: string;
  /** The readable text, already clean; empty when only the link could be kept. */
  html: string;
}

/** The address the writer typed or pasted, "www.example.com" too; null if it is not a web page. */
export function pageUrl(text: string): string | null {
  const s = text.trim();
  if (!s || /\s/.test(s)) return null;
  const href = safeLink(/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]+:\d+/.test(s) ? s : `https://${s}`);
  if (!href || href.startsWith("mailto:")) return null;
  return new URL(href).hostname.includes(".") ? href : null;
}

const NOISE = "nav, aside, footer, form, button, dialog, [hidden], [aria-hidden=true], [role=navigation], [role=complementary], [role=banner], [role=contentinfo], [role=dialog]";

/** The title and the main text of a page. */
export function readPage(source: string, url: string): WebPage {
  const doc = new DOMParser().parseFromString(source, "text/html");
  const meta = doc.querySelector('meta[property="og:title"]')?.getAttribute("content");
  const title = (meta || doc.querySelector("title")?.textContent || doc.querySelector("h1")?.textContent || "").replace(/\s+/g, " ").trim();
  for (const el of doc.querySelectorAll(NOISE)) el.remove();
  const amount = (el: Element) => [...el.querySelectorAll("p")].reduce((n, p) => n + (p.textContent?.trim().length ?? 0), 0);
  // The page says where its text is; otherwise it is whatever holds the most paragraphs directly.
  const marked = [...doc.querySelectorAll("article, main, [role=main]")].sort((a, b) => amount(b) - amount(a))[0];
  let best: Element | null = marked && amount(marked) > 200 ? marked : null;
  if (!best) {
    const score = new Map<Element, number>();
    for (const p of doc.querySelectorAll("p")) if (p.parentElement) score.set(p.parentElement, (score.get(p.parentElement) ?? 0) + (p.textContent?.trim().length ?? 0));
    best = [...score].sort((a, b) => b[1] - a[1])[0]?.[0] ?? doc.body;
  }
  return { url, title: title || new URL(url).hostname, html: best ? cleanElement(best, url) : "" };
}

const MAX_BYTES = 5 * 1024 ** 2;

/** Reads the page where that can be done; if not, or if the site refuses, the link alone. */
export async function fetchPage(url: string): Promise<WebPage> {
  const link: WebPage = { url, title: new URL(url).hostname.replace(/^www\./, ""), html: "" };
  // Plain http is left alone: the desktop app may only call https sites.
  if (!isDesktop() || !url.startsWith("https:")) return link;
  try {
    const res = await netFetch(url, { signal: AbortSignal.timeout(15_000), headers: { Accept: "text/html" } });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/html/i.test(type) || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return link;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > MAX_BYTES) return link;
    const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
    const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /charset=["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset);
    } catch {
      decoder = new TextDecoder();
    }
    return readPage(decoder.decode(bytes), url);
  } catch {
    return link;
  }
}
