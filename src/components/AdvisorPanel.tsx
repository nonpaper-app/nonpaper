import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle } from "lucide-react";
import { advisorMessages, personas, type AdvisorContext, type Exchange, type Persona } from "../ai/advisor";
import { ollamaChat } from "../ai/ollama";
import { localModelFor } from "../ai/local";

type Message = Exchange & { pending?: boolean; error?: boolean; by?: string };

interface Props {
  sceneId: string;
  /** Read when you ask, so the advisor sees the scene as it is now. */
  context: (withProject: boolean) => AdvisorContext;
  ollamaUrl: string;
  model?: string;
  /** Whether the advisor may read sheets, places and timeline: the writer's choice, remembered. */
  readsProject: boolean;
  onReadsProject: (v: boolean) => void;
  onSetupAi: () => void;
  onAdvice: (persona: Persona, model: string, question: string) => void;
}

// The conversation of every scene outlives the tab, as in Research.
const kept = new Map<string, Message[]>();

export function AdvisorPanel({ sceneId, context, ollamaUrl, model, readsProject, onReadsProject, onSetupAi, onAdvice }: Props) {
  const { t, i18n } = useTranslation();
  const [persona, setPersona] = useState<Persona>("editor");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>(() => kept.get(sceneId) ?? []);
  const [noModel, setNoModel] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLLIElement>(null);
  const busy = messages.some((m) => m.pending);

  useEffect(() => {
    kept.set(sceneId, messages);
  }, [sceneId, messages]);
  useEffect(() => () => abort.current?.abort(), []);

  const ask = async () => {
    if (busy) return;
    const question = draft.trim() || t("advisor.defaultQuestion");
    const who = persona;
    const history = messages.filter((m) => !m.pending && !m.error);
    setDraft("");
    setNoModel(false);
    setMessages((m) => [...m, { from: "you", text: question }, { from: who, text: "", pending: true }]);
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: "end" }));
    const update = (patch: Partial<Message>) =>
      setMessages((m) => m.map((msg, i) => (i === m.length - 1 ? { ...msg, ...patch } : msg)));
    const name = await localModelFor(ollamaUrl, model, "advisor");
    if (!name) {
      setNoModel(true);
      setMessages((m) => m.slice(0, -2));
      return;
    }
    abort.current = new AbortController();
    try {
      const ctx = context(readsProject);
      const text = await ollamaChat(
        ollamaUrl,
        name,
        advisorMessages(who, ctx, history, question, i18n.language),
        (soFar) => update({ text: soFar }),
        abort.current.signal,
        { numCtx: 16384 },
      );
      update({ text, pending: false, by: name });
      onAdvice(who, name, question);
    } catch (e) {
      if (abort.current?.signal.aborted) setMessages((m) => m.slice(0, -1));
      else update({ pending: false, error: true, text: t("advisor.error", { error: e instanceof Error ? e.message : String(e) }) });
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-rule p-4">
        <p className="text-[13px] text-graphite">{t("advisor.intro")}</p>
        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-semibold">{t("advisor.persona")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {personas.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={persona === p}
                onClick={() => setPersona(p)}
                title={t(`advisor.personaHints.${p}`)}
                className={`rounded-full border px-2.5 py-0.5 text-[13px] ${
                  persona === p ? "border-pencil-blue bg-blue-wash text-pencil-blue" : "border-rule text-graphite hover:border-graphite"
                }`}
              >
                {t(`advisor.personas.${p}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex items-start gap-2 text-[12.5px]">
          <input
            type="checkbox"
            checked={readsProject}
            onChange={(e) => onReadsProject(e.target.checked)}
            className="mt-0.5 accent-[var(--color-pencil-blue)]"
          />
          <span>
            {t("advisor.readsProject")}
            <span className="block text-graphite">{t("advisor.readsProjectHint")}</span>
          </span>
        </label>
      </div>

      <ol className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {messages.map((m, i) =>
          m.from === "you" ? (
            <li key={i} className="ml-8 rounded-md bg-desk-deep px-3 py-2 text-[13.5px]">
              <span className="sr-only">{t("advisor.you")}: </span>
              {m.text}
            </li>
          ) : (
            <li key={i} className={`arrive border-l-2 pl-3 ${m.error ? "border-pencil-red" : "border-pencil-blue"}`}>
              <span className="text-[12.5px] font-semibold text-pencil-blue">{t(`advisor.personas.${m.from}`)}</span>
              <p className="mt-0.5 font-book text-[14.5px] leading-relaxed whitespace-pre-wrap">
                {m.text || (m.pending && <span className="text-graphite italic">{t("advisor.thinking")}</span>)}
              </p>
              {m.by && <p className="mt-1 text-[11.5px] text-graphite/80">{t("proof.by", { model: m.by })}</p>}
            </li>
          ),
        )}
        {noModel && (
          <li className="rounded-md bg-blue-wash p-2.5 text-[13px]">
            <p>{t("advisor.noModel")}</p>
            <button type="button" onClick={onSetupAi} className="mt-1 underline underline-offset-2">
              {t("proof.run.setup")}
            </button>
          </li>
        )}
        <li ref={end} aria-hidden />
      </ol>

      <form
        className="border-t border-rule p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <label htmlFor="advisor-q" className="sr-only">
          {t("advisor.placeholder")}
        </label>
        <textarea
          id="advisor-q"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("advisor.placeholder")}
          rows={2}
          className="w-full resize-none rounded-md border border-rule bg-paper px-3 py-2 text-[14px] focus:border-pencil-blue focus:outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void ask();
          }}
        />
        {busy ? (
          <button
            type="button"
            onClick={() => abort.current?.abort()}
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-rule px-3 py-1.5 text-[13.5px] hover:border-graphite"
          >
            <LoaderCircle size={14} className="animate-spin" aria-hidden />
            {t("advisor.stop")}
          </button>
        ) : (
          <button
            type="submit"
            className="mt-2 w-full rounded-md bg-pencil-blue px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-pencil-blue/90"
          >
            {t("advisor.ask")}
          </button>
        )}
      </form>
    </div>
  );
}
