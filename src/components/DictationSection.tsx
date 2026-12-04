import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { dictationServerOk } from "../ai/dictation";
import type { Settings } from "../settings";
import { Segmented } from "./SettingsDialog";

/** Dictation: Qwen3-ASR on the computer, or the system's dictation. */
export function DictationSection({ settings, onChange }: { settings: Settings; onChange: (p: Partial<Settings>) => void }) {
  const { t } = useTranslation();
  const [ok, setOk] = useState<boolean | null>(null);

  useEffect(() => {
    if (settings.dictationEngine !== "qwen-local") return;
    let alive = true;
    setOk(null);
    void dictationServerOk(settings.dictationUrl).then((v) => alive && setOk(v));
    return () => {
      alive = false;
    };
  }, [settings.dictationEngine, settings.dictationUrl]);

  return (
    <>
      <p className="mb-5 max-w-[60ch] text-[13.5px] text-graphite">{t("dictation.intro")}</p>
      <section className="mb-7">
        <h3 className="mb-2.5 text-[14px] font-semibold">{t("dictation.engine")}</h3>
        <Segmented
          value={settings.dictationEngine}
          onChange={(dictationEngine) => onChange({ dictationEngine })}
          options={[
            { value: "qwen-local", label: t("dictation.engines.qwen") },
            { value: "system", label: t("dictation.engines.system") },
          ]}
        />
      </section>

      {settings.dictationEngine === "qwen-local" ? (
        <section className="max-w-[60ch]">
          <p className="text-[13.5px]">{t("dictation.qwenText")}</p>
          <p className="mt-3 flex items-center gap-2 text-[13.5px]">
            <span className={`size-2 rounded-full ${ok ? "bg-ink" : "bg-rule"}`} aria-hidden />
            {ok === null ? t("dictation.checking") : ok ? t("dictation.ready") : t("dictation.notReady")}
          </p>
          <label className="mt-4 block text-[12.5px] font-semibold text-graphite" htmlFor="dict-url">
            {t("dictation.server")}
          </label>
          <input
            id="dict-url"
            value={settings.dictationUrl}
            onChange={(e) => onChange({ dictationUrl: e.target.value })}
            className="mt-1 w-full rounded-md border border-rule bg-transparent px-2.5 py-1 font-mono text-[12.5px] focus:border-pencil-blue focus:outline-none"
          />
          <p className="mt-2 text-[12.5px] text-graphite">{t("dictation.desktopNote")}</p>
        </section>
      ) : (
        <p className="max-w-[60ch] text-[13.5px]">{t("dictation.systemText")}</p>
      )}

      <p className="mt-7 text-[12.5px] text-graphite">{t("dictation.shortcut")}</p>
    </>
  );
}
