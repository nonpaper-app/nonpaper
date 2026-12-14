import { netFetch } from "../desktop/http";
import { HttpError } from "./research";

/**
 * The cover illustrator: an image for the front cover, from a description the writer gives.
 * It only ever makes a picture. Title, author and back-cover text are typeset by Nonpaper with real fonts,
 * from the writer's own words: image models misspell letters, and the AI never writes the book's text.
 * Every picture it makes is logged (role "cover") and, on KDP, must be declared as AI-generated.
 *
 * Providers (checked 12 December 2026, see docs/features/publishing.md):
 * - OpenAI Images: works from the browser; the answer is base64.
 * - Gemini images ("Nano Banana"): paid only, and refuses browser calls: desktop app.
 * - Black Forest Labs FLUX: asynchronous (poll until Ready), refuses browser calls: desktop app.
 * - A local server with the Automatic1111 API (Draw Things, Forge, A1111): free, nothing leaves the computer.
 */

export type ArtProvider = "openai" | "gemini" | "bfl" | "local";

export const artProviders: { id: ArtProvider; keyOf?: string; model: string; desktopOnly?: boolean }[] = [
  { id: "openai", keyOf: "gpt", model: "gpt-image-2.6-sunburst" },
  { id: "gemini", keyOf: "gemini", model: "gemini-3.1-flash-image", desktopOnly: true },
  { id: "bfl", keyOf: "bfl", model: "flux-2-pro", desktopOnly: true },
  { id: "local", model: "" },
];

export const localArtUrl = "http://127.0.0.1:7860";

export interface ArtRequest {
  provider: ArtProvider;
  description: string;
  key?: string;
  model?: string;
  /** For the local server. */
  url?: string;
  signal?: AbortSignal;
  /** A cover picture (portrait, room for the title) or a reference picture for Research (landscape). */
  purpose?: "cover" | "reference";
}

export interface Art {
  blob: Blob;
  by: string;
  prompt: string;
}

/** What every provider receives: the writer's description, and the rule that the picture carries no lettering. */
export const artPrompt = (description: string, purpose: "cover" | "reference" = "cover") =>
  purpose === "reference"
    ? `Reference picture for a writer's research, landscape orientation (3:2): mood, light and place, true to the period and setting described. ${description.trim()}
Do not draw any text, letters, words, numbers, logos or signatures.`
    : `Artwork for a book cover, portrait orientation (2:3). ${description.trim()}
Leave calm space in the upper third for a title that will be added later. Do not draw any text, letters, words, numbers, logos or signatures.`;

const negative = "text, letters, words, typography, title, watermark, signature, logo";

const b64ToBlob = (b64: string, type = "image/png") => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
};

async function post(url: string, body: unknown, headers: Record<string, string>, signal?: AbortSignal) {
  const r = await netFetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  if (!r.ok) throw new HttpError(r.status, await r.text());
  return r.json();
}

/** Finds the first base64 image in an answer whose exact shape we do not want to depend on. */
export function findImage(data: unknown): { b64: string; type: string } | null {
  const seen = new Set<unknown>();
  const walk = (v: unknown): { b64: string; type: string } | null => {
    if (!v || typeof v !== "object" || seen.has(v)) return null;
    seen.add(v);
    const o = v as Record<string, unknown>;
    const type = (o.mime_type ?? o.mimeType ?? o.media_type) as string | undefined;
    const data = (o.data ?? o.b64_json ?? o.bytes) as unknown;
    if (typeof data === "string" && data.length > 100 && (!type || type.startsWith("image/"))) return { b64: data, type: type ?? "image/png" };
    for (const x of Object.values(o)) {
      const hit = walk(x);
      if (hit) return hit;
    }
    return null;
  };
  return walk(data);
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(id), reject(new DOMException("aborted", "AbortError"))), { once: true });
  });

export async function makeArt(r: ArtRequest): Promise<Art> {
  const wide = r.purpose === "reference";
  const prompt = artPrompt(r.description, r.purpose);
  const p = artProviders.find((x) => x.id === r.provider)!;
  const model = r.model?.trim() || p.model;
  if (p.keyOf && !r.key?.trim()) throw new Error("missing key");
  const key = r.key?.trim() ?? "";

  if (r.provider === "openai") {
    const data = await post("https://api.openai.com/v1/images/generations", { model, prompt, size: wide ? "1536x1024" : "1024x1536", n: 1 }, { authorization: `Bearer ${key}` }, r.signal);
    const b64 = data.data?.[0]?.b64_json;
    if (!b64) throw new Error("no image");
    return { blob: b64ToBlob(b64), by: model, prompt };
  }

  if (r.provider === "gemini") {
    const data = await post(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      { model, input: [{ type: "text", text: prompt }], response_format: { type: "image", mime_type: "image/png", aspect_ratio: wide ? "3:2" : "2:3", image_size: "2K" } },
      { "x-goog-api-key": key, "Api-Revision": "2026-05-20" },
      r.signal,
    );
    const img = findImage(data);
    if (!img) throw new Error("no image");
    return { blob: b64ToBlob(img.b64, img.type), by: model, prompt };
  }

  if (r.provider === "bfl") {
    const job = await post(`https://api.bfl.ai/v1/${encodeURIComponent(model)}`, wide ? { prompt, width: 1872, height: 1248 } : { prompt, width: 1248, height: 1872 }, { "x-key": key }, r.signal);
    // The result is ready in a few seconds to a minute; its signed link expires after ten minutes.
    for (let i = 0; i < 240; i++) {
      await sleep(500, r.signal);
      const res = await netFetch(job.polling_url, { headers: { "x-key": key }, signal: r.signal });
      if (!res.ok) throw new HttpError(res.status, await res.text());
      const s = await res.json();
      if (s.status === "Ready") {
        const img = await netFetch(s.result.sample, { signal: r.signal });
        return { blob: await img.blob(), by: model, prompt };
      }
      if (s.status === "Error" || s.status === "Failed" || /moderated/i.test(s.status ?? "")) throw new Error(`flux: ${s.status}`);
    }
    throw new Error("timeout");
  }

  // A local Stable Diffusion / FLUX server speaking the Automatic1111 API (Draw Things: Settings › API Server).
  const base = (r.url?.trim() || localArtUrl).replace(/\/+$/, "");
  const data = await post(`${base}/sdapi/v1/txt2img`, { prompt, negative_prompt: negative, width: wide ? 1248 : 832, height: wide ? 832 : 1248, steps: 28 }, {}, r.signal);
  const b64 = data.images?.[0];
  if (!b64) throw new Error("no image");
  return { blob: b64ToBlob(b64.replace(/^data:image\/\w+;base64,/, "")), by: "local", prompt };
}
