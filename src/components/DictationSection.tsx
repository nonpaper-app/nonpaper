import { keysOf, showCombo } from "../commands";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { listen } from "@tauri-apps/api/event";
import { Check, Download, LoaderCircle, Trash2, X } from "lucide-react";
import { desktopDictation, dictationModels, dictationServerOk, type DictationModel, type ModelState } from "../ai/dictation";
import { isDesktop } from "../desktop/tauriFs";
import type { Settings } from "../settings";
import { Segmented } from "./SettingsDialog";

/** Dictation: the system's by default; Qwen3-ASR only if the writer asks for it (it is a download). */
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
            { value: "system", label: t("dictation.engines.system") },
            { value: "qwen-local", label: t("dictation.engines.qwen") },
          ]}
        />
      </section>

      {settings.dictationEngine === "qwen-local" && isDesktop() ? (
        <DesktopModels settings={settings} onChange={onChange} />
      ) : settings.dictationEngine === "qwen-local" ? (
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

      <p className="mt-7 text-[12.5px] text-graphite">{t("dictation.shortcut", { keys: showCombo(keysOf("dictation")) })}</p>
    </>
  );
}

const gb = (bytes: number) => (bytes / 1e9).toFixed(1).replace(".", ",");

/** Desktop: Qwen3-ASR is downloaded only when the writer asks, and can be removed. */
function DesktopModels({ settings, onChange }: { settings: Settings; onChange: (p: Partial<Settings>) => void }) {
  const { t } = useTranslation();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [models, setModels] = useState<ModelState[]>([]);
  const [pull, setPull] = useState<{ id: DictationModel; done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => desktopDictation.models().then(setModels).catch(() => setModels([]));
  useEffect(() => {
    void desktopDictation.available().then(setAvailable);
    void refresh();
    const off = listen<{ id: DictationModel; done: number; total: number }>("dictation-progress", (e) => setPull(e.payload));
    return () => void off.then((f) => f());
  }, []);

  if (available === false) return <p className="max-w-[60ch] text-[13.5px]">{t("dictation.notOnThisSystem")}</p>;

  const get = async (id: DictationModel) => {
    setError(null);
    setPull({ id, done: 0, total: 0 });
    try {
      await desktopDictation.download(id);
      onChange({ dictationModel: id });
    } catch (e) {
      if (String(e) !== "cancelled") setError(String(e));
    }
    setPull(null);
    void refresh();
  };

  return (
    <section className="max-w-[60ch]">
      <p className="mb-3 text-[13.5px]">{t("dictation.qwenText")}</p>
      <ul className="divide-y divide-rule border-y border-rule">
        {dictationModels.map((m) => {
          const st = models.find((x) => x.id === m.id);
          const busy = pull?.id === m.id;
          const pct = busy && pull.total ? Math.round((pull.done / pull.total) * 100) : 0;
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">{t(`dictation.models.${m.id}`)}</p>
                <p className="text-[12.5px] text-graphite">
                  {t(`dictation.modelHints.${m.id}`)} · {t("localAi.size", { size: gb(m.approxGb * 1e9) })}
                </p>
                {busy && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-desk-deep">
                      <span className="block h-full bg-ink transition-[width]" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="w-28 text-right text-[12px] text-graphite tabular-nums">
                      {pull.total ? `${gb(pull.done)} / ${gb(pull.total)} GB` : t("localAi.starting")}
                    </span>
                  </div>
                )}
              </div>
              {st?.installed ? (
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={settings.dictationModel === m.id}
                    onClick={() => onChange({ dictationModel: m.id })}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] ${
                      settings.dictationModel === m.id ? "font-medium" : "text-graphite hover:bg-desk-deep"
                    }`}
                  >
                    {settings.dictationModel === m.id && <Check size={14} aria-hidden />}
                    {settings.dictationModel === m.id ? t("dictation.inUse") : t("dictation.use")}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await desktopDictation.remove(m.id);
                      void refresh();
                    }}
                    aria-label={t("localAi.remove", { name: t(`dictation.models.${m.id}`) })}
                    title={t("localAi.remove", { name: t(`dictation.models.${m.id}`) })}
                    className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-pencil-red"
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              ) : busy ? (
                <button
                  type="button"
                  onClick={() => void desktopDictation.cancel()}
                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] hover:bg-desk-deep"
                >
                  <X size={14} aria-hidden />
                  {t("localAi.cancel")}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!!pull}
                  onClick={() => void get(m.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1 text-[13px] font-medium text-paper disabled:opacity-40"
                >
                  {pull ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />}
                  {t("localAi.get")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-2 text-[12.5px] text-pencil-red">{t("localAi.error", { error })}</p>}
      <p className="mt-3 text-[12.5px] text-graphite">{t("dictation.where")}</p>
    </section>
  );
}
