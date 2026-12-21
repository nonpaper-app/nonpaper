import { netFetch } from "../desktop/http";
import { isDesktop } from "../desktop/tauriFs";

/**
 * Google Drive and Google Docs, with the narrowest permission Google has (drive.file): Nonpaper sees
 * only the documents the writer picks in Google's own picker, and those it creates. No server: the
 * token stays in this page's memory and expires within the hour.
 *
 * Google signs in only from web pages it knows (the website and the local dev server), never from the
 * desktop app's own window. On the desktop the picker runs in the browser on the website, and the
 * result comes back to the app through a one-time address on this computer (see googleViaBrowser).
 */

/** The Google Cloud project "Nonpaper": the OAuth client and the project number are public by design. */
export const GOOGLE_CLIENT_ID = "224225940169-f3cujk3ttmj5g6oqq45b3bj83bsessvl.apps.googleusercontent.com";
const PROJECT_NUMBER = "224225940169";
/** The picker's browser key, restricted to the Picker API and to the site's addresses. Set at build time. */
const PICKER_KEY: string | undefined = import.meta.env.VITE_GOOGLE_PICKER_KEY;
const SCOPE = "https://www.googleapis.com/auth/drive.file";

/** Where the web app lives: the desktop app sends the writer there to sign in and pick. */
export const WEB_APP = import.meta.env.DEV ? "http://localhost:5199/" : "https://nonpaper-app.github.io/nonpaper/app/";

export const GOOGLE_DOC = "application/vnd.google-apps.document";
export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const ODT = "application/vnd.oasis.opendocument.text";

export interface Picked {
  id: string;
  name: string;
  mimeType: string;
}

export interface Token {
  token: string;
  expires: number;
}

/* ---------- In the browser: Google's own scripts ---------- */

interface GoogleGlobal {
  accounts: {
    oauth2: {
      initTokenClient(o: {
        client_id: string;
        scope: string;
        callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void;
        error_callback?: (e: { type: string }) => void;
      }): { requestAccessToken(o?: { prompt?: string }): void };
    };
  };
  picker: {
    DocsView: new (id?: string) => { setMimeTypes(m: string): unknown; setMode(m: string): unknown; setIncludeFolders(b: boolean): unknown };
    ViewId: { DOCS: string };
    DocsViewMode: { LIST: string };
    Action: { PICKED: string; CANCEL: string };
    PickerBuilder: new () => PickerBuilder;
  };
}
interface PickerBuilder {
  addView(v: unknown): PickerBuilder;
  setOAuthToken(t: string): PickerBuilder;
  setDeveloperKey(k: string): PickerBuilder;
  setAppId(id: string): PickerBuilder;
  setLocale(l: string): PickerBuilder;
  setOrigin(o: string): PickerBuilder;
  setCallback(cb: (d: { action: string; docs?: { id: string; name: string; mimeType: string }[] }) => void): PickerBuilder;
  build(): { setVisible(v: boolean): void };
}
declare global {
  interface Window {
    google?: GoogleGlobal;
    gapi?: { load(name: string, cb: () => void): void };
  }
}

const scripts = new Map<string, Promise<void>>();
function loadScript(src: string) {
  let p = scripts.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scripts.delete(src);
        reject(new Error(`Could not load ${src}`));
      };
      document.head.append(s);
    });
    scripts.set(src, p);
  }
  return p;
}

let cached: Token | null = null;
const fresh = (t: Token | null) => !!t && t.expires - Date.now() > 60_000;

export class GoogleCancelled extends Error {}

/** Asks Google for access, in its own popup. Must start from a click: browsers block popups otherwise. */
export async function signIn(): Promise<Token> {
  if (fresh(cached)) return cached!;
  await loadScript("https://accounts.google.com/gsi/client");
  const google = window.google!;
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (!r.access_token) return reject(r.error === "access_denied" ? new GoogleCancelled() : new Error(r.error ?? "No token"));
        cached = { token: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 };
        resolve(cached);
      },
      error_callback: (e) => reject(e.type === "popup_closed" ? new GoogleCancelled() : new Error(e.type)),
    });
    client.requestAccessToken({ prompt: "" });
  });
}

/** Google's file picker, limited to documents Nonpaper can import. Null if the writer closes it. */
export async function pickDocument(token: string, lang: string): Promise<Picked | null> {
  if (!PICKER_KEY) throw new Error("This build has no Google Picker key (VITE_GOOGLE_PICKER_KEY)");
  await loadScript("https://apis.google.com/js/api.js");
  await new Promise<void>((resolve) => window.gapi!.load("picker", resolve));
  const g = window.google!.picker;
  const view = new g.DocsView(g.ViewId.DOCS);
  view.setMimeTypes([GOOGLE_DOC, DOCX, ODT].join(","));
  view.setMode(g.DocsViewMode.LIST);
  return new Promise((resolve) => {
    new g.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(PICKER_KEY)
      .setAppId(PROJECT_NUMBER)
      .setLocale(lang)
      .setOrigin(window.location.origin)
      .setCallback((d) => {
        if (d.action === g.Action.PICKED && d.docs?.[0]) resolve({ id: d.docs[0].id, name: d.docs[0].name, mimeType: d.docs[0].mimeType });
        else if (d.action === g.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

/* ---------- Drive: the same calls from the browser and from the desktop app ---------- */

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** The picked document as a file Nonpaper imports: a Google Doc is exported as Word, the others come as they are. */
export async function download(p: Picked, token: string): Promise<File> {
  const id = encodeURIComponent(p.id);
  const url =
    p.mimeType === GOOGLE_DOC
      ? `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(DOCX)}`
      : `https://www.googleapis.com/drive/v3/files/${id}?alt=media`;
  const r = await netFetch(url, { headers: auth(token) });
  if (!r.ok) throw new Error(`Drive ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  const type = p.mimeType === ODT ? ODT : DOCX;
  const ext = type === ODT ? "odt" : "docx";
  const base = p.name.replace(/\.(docx|odt)$/i, "");
  return new File([bytes], `${base}.${ext}`, { type });
}

/** A multipart/related body: the file's description, then the file. Drive turns the Word file into a Google Doc. */
export function uploadBody(name: string, docx: Uint8Array, boundary: string) {
  const meta = JSON.stringify({ name, mimeType: GOOGLE_DOC });
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${DOCX}\r\n\r\n`;
  const tail = `\r\n--${boundary}--\r\n`;
  const enc = new TextEncoder();
  const a = enc.encode(head);
  const b = enc.encode(tail);
  const out = new Uint8Array(a.length + docx.length + b.length);
  out.set(a);
  out.set(docx, a.length);
  out.set(b, a.length + docx.length);
  return out;
}

/** Creates a Google Doc from a Word file and returns its address. */
export async function uploadAsGoogleDoc(name: string, docx: Blob, token: string): Promise<string> {
  const boundary = `nonpaper-${crypto.randomUUID()}`;
  const body = uploadBody(name, new Uint8Array(await docx.arrayBuffer()), boundary);
  const r = await netFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", {
    method: "POST",
    headers: { ...auth(token), "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!r.ok) throw new Error(`Drive ${r.status}`);
  const j = (await r.json()) as { id: string; webViewLink?: string };
  return j.webViewLink ?? `https://docs.google.com/document/d/${j.id}/edit`;
}

/* ---------- The desktop app: sign in and pick in the browser ---------- */

export type BridgeAction = "pick" | "token";

export interface BridgeResult {
  token: Token;
  picked?: Picked;
}

/** What the website sends back to the app's one-time address, read and checked. */
export function readBridgeReply(query: string, state: string): BridgeResult | "cancelled" {
  const q = new URLSearchParams(query);
  if (q.get("state") !== state) throw new Error("The reply does not belong to this request");
  if (q.get("cancel")) return "cancelled";
  const token = q.get("token");
  if (!token) throw new Error("No token in the reply");
  const expiresIn = Number(q.get("expires") ?? 3600);
  const id = q.get("id");
  return {
    token: { token, expires: Date.now() + expiresIn * 1000 },
    picked: id ? { id, name: q.get("name") ?? "Google Docs", mimeType: q.get("mime") ?? GOOGLE_DOC } : undefined,
  };
}

/** The website page that signs in (and picks) for the desktop app. */
export function bridgeUrl(action: BridgeAction, port: number, state: string, lang: string) {
  const q = new URLSearchParams({ connect: "google", action, port: String(port), state, lang });
  return `${WEB_APP}?${q}`;
}

async function viaBrowser(action: BridgeAction, lang: string): Promise<BridgeResult | "cancelled"> {
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  const state = crypto.randomUUID();
  let unlisten: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    let resolveReply!: (value: string) => void;
    let rejectReply!: (reason: Error) => void;
    const reply = new Promise<string>((resolve, reject) => { resolveReply = resolve; rejectReply = reject; });
    unlisten = await listen<string>("bridge-reply", (e) => resolveReply(e.payload));
    timer = setTimeout(() => rejectReply(new Error("Google sign-in timed out. Try again.")), 10 * 60_000);
    const port = await invoke<number>("bridge_listen");
    await openUrl(bridgeUrl(action, port, state, lang));
    return readBridgeReply(await reply, state);
  } finally {
    if (timer) clearTimeout(timer);
    unlisten?.();
  }
}

/** A document picked in Google Drive, ready for the import dialog. Null if the writer gave up. */
export async function importFromGoogle(lang: string): Promise<File | null> {
  if (isDesktop()) {
    const r = await viaBrowser("pick", lang);
    if (r === "cancelled" || !r.picked) return null;
    cached = r.token;
    return download(r.picked, r.token.token);
  }
  try {
    const { token } = await signIn();
    const picked = await pickDocument(token, lang);
    return picked ? download(picked, token) : null;
  } catch (e) {
    if (e instanceof GoogleCancelled) return null;
    throw e;
  }
}

/** Sends a Word file to Google Docs and returns the new document's address. Null if the writer gave up. */
export async function sendToGoogleDocs(name: string, docx: Blob, lang: string): Promise<string | null> {
  let token: string;
  if (fresh(cached)) token = cached!.token;
  else if (isDesktop()) {
    const r = await viaBrowser("token", lang);
    if (r === "cancelled") return null;
    cached = r.token;
    token = r.token.token;
  } else {
    try {
      token = (await signIn()).token;
    } catch (e) {
      if (e instanceof GoogleCancelled) return null;
      throw e;
    }
  }
  return uploadAsGoogleDoc(name, docx, token);
}
