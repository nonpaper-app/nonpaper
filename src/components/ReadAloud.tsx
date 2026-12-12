import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Square, Volume2 } from "lucide-react";

interface Props {
  /** The selection if there is one, else the whole scene. */
  text: () => string;
  language: "it" | "en";
}

/**
 * Reading aloud with the system's voices, an old editor's trick to hear the rhythm and the stumbles.
 * Nothing leaves the computer.
 */
export function ReadAloud({ text, language }: Props) {
  const { t } = useTranslation();
  const [speaking, setSpeaking] = useState(false);
  const utter = useRef<SpeechSynthesisUtterance | null>(null);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!supported) return null;

  const start = () => {
    const s = text().trim();
    if (!s) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(s);
    const lang = language === "it" ? "it-IT" : "en-GB";
    u.lang = lang;
    // A local voice of the manuscript's language, if the system has one.
    const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(language));
    u.voice = voices.find((v) => v.localService && v.default) ?? voices.find((v) => v.localService) ?? voices[0] ?? null;
    u.rate = 0.95;
    u.onend = u.onerror = () => setSpeaking(false);
    utter.current = u;
    synth.speak(u);
    setSpeaking(true);
  };

  return (
    // Floats above the dictation button, in the same corner of the page.
    <div className="pointer-events-none sticky bottom-0 z-10 h-0">
      <div className="pointer-events-auto absolute right-1 bottom-16">
    <button
      type="button"
      onClick={() => (speaking ? (window.speechSynthesis.cancel(), setSpeaking(false)) : start())}
      aria-pressed={speaking}
      title={speaking ? t("readAloud.stop") : t("readAloud.start")}
      aria-label={speaking ? t("readAloud.stop") : t("readAloud.start")}
      className="read-aloud grid size-10 place-items-center rounded-full bg-paper text-graphite shadow-[0_0_0_1px_var(--color-rule),0_6px_18px_-8px_rgb(0_0_0/0.35)] hover:text-ink aria-pressed:text-ink"
    >
      {speaking ? <Square size={15} aria-hidden /> : <Volume2 size={17} aria-hidden />}
    </button>
      </div>
    </div>
  );
}
