/**
 * Dictation: the voice is recorded in the browser and transcribed with Qwen3-ASR (Apache-2.0).
 * The engine speaks OpenAI's transcription protocol (/audio/transcriptions):
 * in the desktop version Nonpaper itself will provide it (Qwen3-ASR via MLX on the Mac),
 * in the prototype any compatible local server.
 */

export async function dictationServerOk(url: string): Promise<boolean> {
  try {
    const r = await fetch(`${url.replace(/\/+$/, "")}/models`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function transcribe(url: string, audio: Blob, language: string): Promise<string> {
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
