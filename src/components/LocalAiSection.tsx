import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Check, Download, ExternalLink, LoaderCircle, RefreshCw, Trash2, X } from "lucide-react";
import {
  catalog,
  localTasks,
  ollamaGenerate,
  ollamaModels,
  ollamaPull,
  ollamaRemove,
  ollamaVersion,
  pullStore,
  type LocalModel,
  type LocalTask,
} from "../ai/ollama";
import { Menu } from "./Menu";

interface Props {
  url: string;
  assigned: Partial<Record<LocalTask, string>>;
  onAssign: (assigned: Partial<Record<LocalTask, string>>) => void;
}

const gb = (bytes: number) => (bytes / 1e9).toFixed(1).replace(".", ",");

/** AI on the computer, by click: no terminal, no names to remember. */
export function LocalAiSection({ url, assigned, onAssign }: Props) {
  const { t } = useTranslation();
  const [version, setVersion] = useState<string | null | undefined>(undefined);
  const [models, setModels] = useState<LocalModel[]>([]);
  const pulls = useSyncExternalStore(pullStore.subscribe, pullStore.get);

  const refresh = useCallback(async () => {
    const v = await ollamaVersion(url);
    setVersion(v);
    setModels(v ? await ollamaModels(url).catch(() => []) : []);
  }, [url]);

  // Until Ollama is there, keep checking on its own: as soon as you install it, the page notices.
  useEffect(() => {
    void refresh();
    if (version) return;
    const id = window.setInterval(refresh, 3000);
    return () => window.clearInterval(id);
  }, [refresh, version]);

  const installed = new Set(models.map((m) => m.name));

  // Automatically assign newly downloaded models to jobs that are still unassigned.
  useEffect(() => {
    const next = { ...assigned };
    let changed = false;
    for (const task of localTasks) {
      if (next[task] && installed.has(next[task]!)) continue;
      const pick = catalog.find((c) => c.tasks.includes(task) && installed.has(c.name) && !c.light) ??
        catalog.find((c) => c.tasks.includes(task) && installed.has(c.name));
      if (pick?.name !== next[task]) {
        next[task] = pick?.name;
        changed = true;
      }
    }
    if (changed) onAssign(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models]);

  if (version === undefined)
    return (
      <p className="flex items-center gap-2 text-[13.5px] text-graphite">
        <LoaderCircle size={14} className="animate-spin" aria-hidden />
        {t("localAi.checking")}
      </p>
    );

  if (!version)
    return (
      <div className="max-w-[60ch]">
        <p className="text-[14px] font-semibold">{t("localAi.missingTitle")}</p>
        <p className="mt-1 text-[13.5px] text-graphite">{t("localAi.missingText")}</p>
        <div className="mt-3 flex gap-2">
          <a
            href="https://ollama.com/download"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper"
          >
            <ExternalLink size={14} aria-hidden />
            {t("localAi.download")}
          </a>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] hover:bg-desk-deep"
          >
            <RefreshCw size={14} aria-hidden />
            {t("localAi.recheck")}
          </button>
        </div>
        <p className="mt-3 flex items-center gap-2 text-[12.5px] text-graphite">
          <LoaderCircle size={12} className="animate-spin" aria-hidden />
          {t("localAi.waiting")}
        </p>
        <p className="mt-5 text-[12.5px] text-graphite">{t("localAi.desktopNote")}</p>
      </div>
    );

  const others = models.filter((m) => !catalog.some((c) => c.name === m.name));

  return (
    <div>
      <p className="mb-5 flex items-center gap-2 text-[13.5px]">
        <span className="size-2 rounded-full bg-ink" aria-hidden />
        {t("localAi.found", { version })}
      </p>

      <h3 className="mb-2 text-[14px] font-semibold">{t("localAi.modelsTitle")}</h3>
      <ul className="mb-7 divide-y divide-rule border-y border-rule">
        {catalog.map((c) => {
          const pull = pulls.get(c.name);
          const have = installed.has(c.name);
          const pct = pull && pull.total ? Math.round((pull.done / pull.total) * 100) : 0;
          return (
            <li key={c.name} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">
                  {t(`localAi.catalog.${c.label}`)}
                  <span className="ml-2 font-mono text-[11.5px] font-normal text-graphite">{c.name}</span>
                </p>
                <p className="text-[12.5px] text-graphite">
                  {t(`localAi.catalog.${c.hint}`)} · {t("localAi.size", { size: gb(c.approxGb * 1e9) })}
                </p>
                {pull && !pull.error && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-desk-deep">
                      <span className="block h-full bg-pencil-blue transition-[width]" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="w-28 text-right text-[12px] text-graphite tabular-nums">
                      {pull.total ? `${gb(pull.done)} / ${gb(pull.total)} GB` : t("localAi.starting")}
                    </span>
                  </div>
                )}
                {pull?.error && <p className="mt-1 text-[12.5px] text-pencil-red">{t("localAi.error", { error: pull.error })}</p>}
              </div>
              {have ? (
                <span className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[13px]">
                    <Check size={14} aria-hidden />
                    {t("localAi.installed")}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await ollamaRemove(url, c.name);
                      void refresh();
                    }}
                    aria-label={t("localAi.remove", { name: c.name })}
                    title={t("localAi.remove", { name: c.name })}
                    className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-pencil-red"
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              ) : pull && !pull.error ? (
                <button
                  type="button"
                  onClick={() => pull.controller.abort()}
                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] hover:bg-desk-deep"
                >
                  <X size={14} aria-hidden />
                  {t("localAi.cancel")}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void ollamaPull(url, c.name, refresh)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1 text-[13px] font-medium text-paper"
                >
                  <Download size={14} aria-hidden />
                  {t("localAi.get")}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <h3 className="text-[14px] font-semibold">{t("localAi.tasksTitle")}</h3>
      <p className="mt-0.5 mb-2 text-[13px] text-graphite">{t("localAi.tasksHint")}</p>
      <ul className="max-w-xl">
        {localTasks.map((task) => (
          <li key={task} className="flex items-center gap-3 py-1.5">
            <span className="w-44 text-[13.5px]">{t(`localAi.tasks.${task}`)}</span>
            <Menu
              label={t(`localAi.tasks.${task}`)}
              align="left"
              triggerClassName="inline-flex min-w-48 items-center justify-between gap-2 rounded-md bg-desk-deep px-2.5 py-1 text-left font-mono text-[12.5px] hover:bg-rule aria-expanded:bg-rule"
              trigger={<span>{assigned[task] ?? t("localAi.none")}</span>}
            >
              {(close) =>
                models.length ? (
                  [...models.filter((m) => catalog.some((c) => c.name === m.name)), ...others].map((m) => (
                    <button
                      key={m.name}
                      type="button"
                      role="menuitemradio"
                      aria-checked={assigned[task] === m.name}
                      onClick={() => {
                        onAssign({ ...assigned, [task]: m.name });
                        close();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left font-mono text-[12.5px] hover:bg-desk-deep focus-visible:bg-desk-deep"
                    >
                      <Check size={13} className={assigned[task] === m.name ? "" : "invisible"} aria-hidden />
                      {m.name}
                      <span className="ml-auto pl-3 font-sans text-graphite">{gb(m.size)} GB</span>
                    </button>
                  ))
                ) : (
                  <p className="px-2 py-1 text-[13px] text-graphite">{t("localAi.noModels")}</p>
                )
              }
            </Menu>
            {task === "proof" && assigned.proof && <TryProof url={url} model={assigned.proof} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A real test: the model corrects a sentence with the errors from the sample scene. */
function TryProof({ url, model }: { url: string; model: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<{ busy: boolean; out?: string; error?: string; ms?: number }>({ busy: false });
  const run = async () => {
    setState({ busy: true });
    const start = performance.now();
    try {
      const out = await ollamaGenerate(url, model, t("localAi.tryPrompt"));
      setState({ busy: false, out, ms: performance.now() - start });
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : String(e) });
    }
  };
  return (
    <div className="relative">
      <button
        type="button"
        onClick={run}
        disabled={state.busy}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-pencil-blue hover:bg-blue-wash"
      >
        {state.busy && <LoaderCircle size={13} className="animate-spin" aria-hidden />}
        {state.busy ? t("localAi.trying") : t("localAi.try")}
      </button>
      {(state.out || state.error) && (
        <div className="arrive absolute top-full right-0 z-10 mt-1 w-96 rounded-lg bg-paper p-3 shadow-[0_0_0_1px_var(--color-rule),0_16px_36px_-16px_rgb(0_0_0/0.45)]">
          {state.error ? (
            <p className="text-[13px] text-pencil-red">{state.error}</p>
          ) : (
            <>
              <p className="whitespace-pre-wrap font-book text-[14px] leading-snug">{state.out}</p>
              <p className="mt-2 text-[11.5px] text-graphite">
                {t("localAi.tryTime", { s: ((state.ms ?? 0) / 1000).toFixed(1).replace(".", ",") })}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
