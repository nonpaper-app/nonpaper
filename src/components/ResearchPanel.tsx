import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookmarkPlus, Check, LoaderCircle, TextSelect } from "lucide-react";
import {
  agents,
  defaultAgents,
  sampleAnswers,
  sampleQuestion,
  type SampleAnswer,
} from "../data/sample";

type Result = { agentId: string; answer: SampleAnswer | null; saved: boolean };

interface Props {
  getSelection: () => string;
  onSave: (agentName: string, question: string, answer: SampleAnswer) => void;
  /** Agents enabled in Settings. */
  enabledAgents: string[];
}

export function ResearchPanel({ getSelection, onSave, enabledAgents }: Props) {
  const available = agents.filter((a) => enabledAgents.includes(a.id));
  const { t } = useTranslation();
  const [question, setQuestion] = useState(sampleQuestion);
  const [chosen, setChosen] = useState<string[]>(defaultAgents.filter((id) => enabledAgents.includes(id)));
  const [results, setResults] = useState<Result[]>([]);
  const [asked, setAsked] = useState("");
  const timers = useRef<number[]>([]);

  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const ask = () => {
    if (!question.trim() || chosen.length === 0) return;
    timers.current.forEach(clearTimeout);
    const q = question.trim();
    setAsked(q);
    const order = available.filter((a) => chosen.includes(a.id)).map((a) => a.id);
    setResults(order.map((agentId) => ({ agentId, answer: null, saved: false })));
    // Simulates agents answering at different times, in parallel.
    timers.current = order.map((agentId, i) =>
      window.setTimeout(
        () =>
          setResults((rs) =>
            rs.map((r) => (r.agentId === agentId ? { ...r, answer: sampleAnswers[agentId] } : r)),
          ),
        700 + i * 450 + Math.random() * 300,
      ),
    );
  };

  const save = (r: Result) => {
    if (!r.answer) return;
    const agent = agents.find((a) => a.id === r.agentId)!;
    onSave(agent.name, asked, r.answer);
    setResults((rs) => rs.map((x) => (x.agentId === r.agentId ? { ...x, saved: true } : x)));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-rule p-4">
        <p className="text-[13px] text-graphite">{t("research.intro")}</p>
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <label htmlFor="research-q" className="text-[12.5px] font-semibold">
              {t("research.question")}
            </label>
            <button
              type="button"
              onClick={() => {
                const s = getSelection();
                if (s) setQuestion(s);
              }}
              className="inline-flex items-center gap-1 text-[12.5px] text-pencil-blue hover:underline"
            >
              <TextSelect size={13} aria-hidden />
              {t("research.useSelection")}
            </button>
          </div>
          <textarea
            id="research-q"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t("research.placeholder")}
            rows={3}
            className="w-full resize-none rounded-md border border-rule bg-paper px-3 py-2 text-[14px] leading-snug focus:border-pencil-blue focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask();
            }}
          />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-semibold">{t("research.agents")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {available.map((a) => {
              const on = chosen.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(a.id)}
                  className={`rounded-full border px-2.5 py-0.5 text-[13px] ${
                    on
                      ? "border-pencil-blue bg-blue-wash text-pencil-blue"
                      : "border-rule text-graphite hover:border-graphite"
                  }`}
                >
                  {a.name}
                  {a.local && <span className="ml-1 text-[11.5px] opacity-75">{t("research.local")}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
        <button
          type="button"
          onClick={ask}
          disabled={chosen.length === 0 || !question.trim()}
          className="w-full rounded-md bg-pencil-blue px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-pencil-blue/90 disabled:opacity-40"
        >
          {chosen.length === 0 ? t("research.noAgents") : t("research.ask", { count: chosen.length })}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {results.length > 0 && (
          <p className="px-4 pt-3 text-[12px] text-graphite">{t("research.sample")}</p>
        )}
        <ol aria-live="polite">
          {results.map((r) => {
            const agent = agents.find((a) => a.id === r.agentId)!;
            return (
              <li key={r.agentId} className="border-b border-rule px-4 py-3 last:border-b-0">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-pencil-blue">{agent.name}</span>
                  {!r.answer && (
                    <LoaderCircle size={14} className="animate-spin text-graphite" aria-label={t("research.asking")} />
                  )}
                </div>
                {r.answer && (
                  <div className="arrive">
                    <p className="font-book text-[14.5px] leading-relaxed">{r.answer.text}</p>
                    {r.answer.sources.length > 0 && (
                      <div className="mt-2">
                        <span className="text-[12px] font-semibold text-graphite">{t("research.sources")}</span>
                        <ul className="mt-0.5 space-y-0.5">
                          {r.answer.sources.map((s) => (
                            <li key={s.url}>
                              <a
                                href={s.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[12.5px] text-pencil-blue underline decoration-pencil-blue/30 underline-offset-2 hover:decoration-pencil-blue"
                              >
                                {s.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => save(r)}
                      disabled={r.saved}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-rule px-2 py-1 text-[12.5px] hover:border-graphite disabled:border-transparent disabled:text-graphite"
                    >
                      {r.saved ? <Check size={13} aria-hidden /> : <BookmarkPlus size={13} aria-hidden />}
                      {r.saved ? t("research.saved") : t("research.save")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
