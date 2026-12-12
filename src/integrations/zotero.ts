import { netFetch } from "../desktop/http";
import { HttpError } from "../ai/research";

/**
 * Zotero, read only: search the writer's library and bring a reference into Research, with its formatted
 * citation and bibliography entry (checked 12 December 2026):
 * - Local API, Zotero 7+: http://localhost:23119/api/, the same paths as the Web API with user id 0. Zotero
 *   must allow it (Settings › Advanced › "Allow other applications on this computer to communicate with Zotero").
 *   No key; writing through it needs Zotero 10, and we never write.
 * - Web API v3: https://api.zotero.org/users/<id>/, with a key from zotero.org/settings/keys.
 * Neither documents browser calls (CORS): the desktop app sends them from its own process.
 */

export interface ZoteroSettings {
  source: "local" | "web";
  /** The numeric user id, for the Web API. */
  userId: string;
  /** CSL style for citations, e.g. "apa", "chicago-note-bibliography", "modern-language-association". */
  style: string;
}

export const zoteroDefault: ZoteroSettings = { source: "local", userId: "", style: "chicago-note-bibliography" };

export interface ZoteroItem {
  key: string;
  title: string;
  creators: string;
  date: string;
  url?: string;
  abstract?: string;
  /** Formatted in the chosen style, as HTML from Zotero. */
  citation: string;
  bib: string;
}

export class ZoteroUnavailable extends Error {}

export function zoteroBase(z: ZoteroSettings): string {
  return z.source === "local" ? "http://localhost:23119/api/users/0" : `https://api.zotero.org/users/${encodeURIComponent(z.userId.trim())}`;
}

/** Zotero sends citations as HTML fragments: keep their text, drop their markup. */
export const htmlText = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

type Raw = {
  key: string;
  data?: { itemType?: string; title?: string; date?: string; url?: string; abstractNote?: string; creators?: { lastName?: string; firstName?: string; name?: string }[] };
  citation?: string;
  bib?: string;
};

export function toItem(r: Raw): ZoteroItem | null {
  const d = r.data ?? {};
  // Notes and attachments are not references.
  if (d.itemType === "note" || d.itemType === "attachment" || d.itemType === "annotation") return null;
  const creators = (d.creators ?? []).map((c) => c.name ?? [c.firstName, c.lastName].filter(Boolean).join(" ")).filter(Boolean);
  return {
    key: r.key,
    title: d.title ?? "",
    creators: creators.length > 3 ? `${creators.slice(0, 3).join(", ")} et al.` : creators.join(", "),
    date: d.date ?? "",
    url: d.url || undefined,
    abstract: d.abstractNote || undefined,
    citation: htmlText(r.citation ?? ""),
    bib: htmlText(r.bib ?? ""),
  };
}

export async function searchZotero(query: string, z: ZoteroSettings, key: string | undefined, signal?: AbortSignal): Promise<ZoteroItem[]> {
  if (z.source === "web" && (!z.userId.trim() || !key?.trim())) throw new ZoteroUnavailable("missing");
  const params = new URLSearchParams({ q: query, qmode: "titleCreatorYear", include: "data,citation,bib", style: z.style || zoteroDefault.style, limit: "25", itemType: "-attachment" });
  const headers: Record<string, string> = { "Zotero-API-Version": "3" };
  if (z.source === "web") headers["Zotero-API-Key"] = key!.trim();
  let r: Response;
  try {
    r = await netFetch(`${zoteroBase(z)}/items?${params}`, { headers, signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    // Zotero closed, or the browser blocked the call.
    throw new ZoteroUnavailable("offline");
  }
  // 403 from the local API: Zotero is open but does not allow other applications.
  if (r.status === 403 && z.source === "local") throw new ZoteroUnavailable("forbidden");
  if (!r.ok) throw new HttpError(r.status, await r.text());
  const list = (await r.json()) as Raw[];
  return list.map(toItem).filter((x): x is ZoteroItem => !!x);
}
