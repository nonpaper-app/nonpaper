import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle, Mic, Square } from "lucide-react";
import { isDesktop } from "../desktop/tauriFs";
import { startRecording, transcribe, type DictationModel } from "../ai/dictation";

interface Props {
  engine: "qwen-local" | "system";
  url: string;
  model: DictationModel;
  language: string;
  onText: (text: string) => void;
  onOpenSettings: () => void;
}

/** The microphone beside the page. ⌘⇧D to start and stop. */
export function DictationButton({ engine, url, model, language, onText, onOpenSettings }: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [level, setLevel] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const stopRef = useRef<null | (() => Promise<Blob>)>(null);

  const toggle = async () => {
    setMessage(null);
    if (engine === "system") {
      setMessage(t("dictation.systemHint"));
      return;
    }
    if (state === "rec" && stopRef.current) {
      const audio = await stopRef.current();
      stopRef.current = null;
      setState("busy");
      try {
        const text = await transcribe(url, audio, language, model);
        if (text) onText(text);
      } catch {
        setMessage(t(isDesktop() ? "dictation.noModel" : "dictation.noServer"));
      }
      setState("idle");
      return;
    }
    if (state !== "idle") return;
    try {
      stopRef.current = await startRecording(setLevel);
      setState("rec");
    } catch {
      setMessage(t("dictation.noMic"));
    }
  };

  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        void toggleRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="pointer-events-none sticky bottom-0 z-10 h-0">
      <div className="absolute right-0 bottom-0 flex flex-col items-end gap-2">
      {message && (
        <div className="arrive pointer-events-auto max-w-80 rounded-lg bg-paper p-3 text-[13px] shadow-[0_0_0_1px_var(--color-rule),0_16px_36px_-16px_rgb(0_0_0/0.45)]">
          <p>{message}</p>
          <button type="button" onClick={onOpenSettings} className="mt-1.5 text-pencil-blue hover:underline">
            {t("dictation.settings")}
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => void toggle()}
        aria-pressed={state === "rec"}
        title={`${state === "rec" ? t("dictation.stop") : t("dictation.start")} (⌘⇧D)`}
        aria-label={state === "rec" ? t("dictation.stop") : t("dictation.start")}
        className={`pointer-events-auto relative flex size-11 items-center justify-center rounded-full shadow-[0_0_0_1px_var(--color-rule),0_8px_20px_-10px_rgb(0_0_0/0.5)] ${
          state === "rec" ? "bg-pencil-blue text-paper" : "bg-paper text-graphite hover:text-ink"
        }`}
      >
        {state === "rec" && (
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-pencil-blue/30 transition-transform duration-75"
            style={{ transform: `scale(${1 + level * 0.6})` }}
          />
        )}
        <span className="relative">
          {state === "busy" ? (
            <LoaderCircle size={18} className="animate-spin" />
          ) : state === "rec" ? (
            <Square size={15} fill="currentColor" />
          ) : (
            <Mic size={18} />
          )}
        </span>
      </button>
      </div>
    </div>
  );
}
