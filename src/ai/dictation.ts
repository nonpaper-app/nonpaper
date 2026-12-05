/**
 * Dictation with Qwen3-ASR (Apache-2.0), only if the writer asks for it.
 * - Desktop app: the model is downloaded on request and runs inside the app
 *   (antirez/qwen-asr, C, see src-tauri/src/dictation.rs). Not on Windows yet.
 * - Browser prototype: any local server that speaks OpenAI's /audio/transcriptions.
 */
import { invoke } from "@tauri-apps/api/core";
import { isDesktop } from "../desktop/tauriFs";

export const dictationModels = [
  { id: "qwen3-asr-0.6b", approxGb: 1.9 },
  { id: "qwen3-asr-1.7b", approxGb: 4.7 },
] as const;
export type DictationModel = (typeof dictationModels)[number]["id"];

export type ModelState = { id: DictationModel; installed: boolean; bytes: number };

export const desktopDictation = {
  available: () => invoke<boolean>("dictation_available"),
  models: () => invoke<ModelState[]>("dictation_models"),
  download: (id: DictationModel) => invoke<void>("dictation_download", { id }),
  cancel: () => invoke<void>("dictation_cancel"),
  remove: (id: DictationModel) => invoke<void>("dictation_remove", { id }),
};

const languageNames: Record<string, string> = { it: "Italian", en: "English" };

/** The recording, decoded and resampled to what the model wants: mono float32 at 16 kHz. */
async function to16k(audio: Blob): Promise<Float32Array> {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await audio.arrayBuffer());
  void ctx.close();
  const frames = Math.ceil(decoded.duration * 16000);
  const off = new OfflineAudioContext(1, frames, 16000);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

export async function dictationServerOk(url: string): Promise<boolean> {
  try {
    const r = await fetch(`${url.replace(/\/+$/, "")}/models`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function transcribe(url: string, audio: Blob, language: string, model: DictationModel): Promise<string> {
  if (isDesktop()) {
    const samples = await to16k(audio);
    const text = await invoke<string>("dictation_transcribe", new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), {
      headers: { "x-model": model, "x-language": languageNames[language] ?? "" },
    });
    return text.trim();
  }
  const form = new FormData();
  form.append("file", audio, "dettatura.webm");
  form.append("model", "qwen3-asr");
  form.append("language", language);
  const r = await fetch(`${url.replace(/\/+$/, "")}/audio/transcriptions`, { method: "POST", body: form });
  if (!r.ok) throw new Error(await r.text());
  return ((await r.json()) as { text: string }).text.trim();
}

/** Recorder with microphone level, to show that it's listening. */
export async function startRecording(onLevel: (level: number) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.frequencyBinCount);
  let raf = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    onLevel(Math.min(1, peak / 64));
    raf = requestAnimationFrame(tick);
  };
  tick();
  rec.start();
  return () =>
    new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        resolve(new Blob(chunks, { type: rec.mimeType }));
      };
      rec.stop();
    });
}
