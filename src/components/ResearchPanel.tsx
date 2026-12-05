import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUp, Check, ChevronDown, LoaderCircle, TextSelect } from "lucide-react";
import { agents, defaultAgents, sampleAnswers, sampleQuestion, type SampleAnswer } from "../data/sample";
import { Menu } from "./Menu";

type Answer = { agentId: string; answer: SampleAnswer | null; saved: boolean };
type Exchange = { id: number; question: string; answers: Answer[] };

interface Props {
  getSelection: () => string;
  onSave: (agentName: string, question: string, answer: SampleAnswer) => void;
  /** Agents enabled in Settings. */
  enabledAgents: string[];
}

// The conversation outlives the tab: switching to Notebook and back keeps it.
let kept: { thread: Exchange[]; draft: string; chosen: string[] | null } = { thread: [], draft: sampleQuestion, chosen: null };

/** Research as a notebook: questions and answers stay in order, you write at the bottom. */
export function ResearchPanel({ getSelection, onSave, enabledAgents }: Props) {
  const { t } = useTranslation();
  const available = agents.filter((a) => enabledAgents.includes(a.id));
  const [thread, setThread] = useState<Exchange[]>(kept.thread);
  const [draft, setDraft] = useState(kept.draft);
  const [chosen, setChosen] = useState<string[]>(kept.chosen ?? defaultAgents.filter((id) => enabledAgents.includes(id)));
  const [openOld, setOpenOld] = useState<number[]>([]);
  const timers = useRef<number[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    kept = { thread, draft, chosen };
  }, [thread, draft, chosen]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Grow the field with the text, up to a few lines.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  const picked = available.filter((a) => chosen.includes(a.id));
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const ask = () => {
    const question = draft.trim();
    if (!question || picked.length === 0) return;
    const id = Date.now();
    setThread((th) => [...th, { id, question, answers: picked.map((a) => ({ agentId: a.id, answer: null, saved: false })) }]);
    setDraft("");
    setOpenOld([]);
    // Simulates agents answering at different times, in parallel.
    picked.forEach((a, i) =>
      timers.current.push(
        window.setTimeout(
          () =>
            setThread((th) =>
              th.map((x) =>
                x.id !== id ? x : { ...x, answers: x.answers.map((r) => (r.agentId === a.id ? { ...r, answer: sampleAnswers[a.id] } : r)) },
              ),
            ),
          700 + i * 450 + Math.random() * 300,
        ),
      ),
    );
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: "end" }));
  };

  const save = (ex: Exchange, r: Answer) => {
    if (!r.answer || r.saved) return;
    onSave(agents.find((a) => a.id === r.agentId)!.name, ex.question, r.answer);
    setThread((th) =>
      th.map((x) => (x.id !== ex.id ? x : { ...x, answers: x.answers.map((y) => (y.agentId === r.agentId ? { ...y, saved: true } : y)) })),
    );
  };

  const last = thread.length - 1;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4">
        {thread.length === 0 ? (
          <p className="max-w-[34ch] pt-2 font-book text-[15.5px] leading-snug text-graphite italic">{t("research.intro")}</p>
        ) : (
          <p className="mb-3 text-[12px] text-graphite">{t("research.sample")}</p>
        )}

        {thread.map((ex, i) => {
          const old = i < last && !openOld.includes(ex.id);
          if (old)
            return (
              <button
                key={ex.id}
                type="button"
                aria-expanded={false}
                onClick={() => setOpenOld((o) => [...o, ex.id])}
                className="block w-full border-b border-rule py-2 text-left font-book text-[15px] leading-snug text-graphite italic hover:text-ink"
              >
                {ex.question}
              </button>
            );
          const done = ex.answers.filter((r) => r.answer).length;
          return (
            <section key={ex.id} aria-label={ex.question} className="pt-2">
              <h3 className="font-book text-[19px] leading-tight font-normal italic">{ex.question}</h3>
              <p className="mt-1.5 mb-3 flex items-center gap-1.5 text-[12px] text-graphite" aria-live="polite">
                {done < ex.answers.length && <LoaderCircle size={12} className="animate-spin" aria-hidden />}
                {done < ex.answers.length
                  ? t("research.answering", { done, count: ex.answers.length })
                  : t("research.answered", { count: done })}
              </p>
              <ol>
                {ex.answers.map((r) => (
                  <li key={r.agentId} className="mb-3.5 border-b border-rule pb-3.5">
                    <div className="mb-0.5 flex items-center justify-between">
                      <span className="text-[12.5px] font-semibold">{agents.find((a) => a.id === r.agentId)!.name}</span>
                      {r.answer ? (
                        <button
                          type="button"
                          onClick={() => save(ex, r)}
                          disabled={r.saved}
                          title={t("research.saveHint")}
                          className="inline-flex items-center gap-1 rounded px-1 text-[12px] text-graphite hover:text-ink disabled:hover:text-graphite"
                        >
                          {r.saved && <Check size={12} aria-hidden />}
                          {r.saved ? t("research.saved") : t("research.save")}
                        </button>
                      ) : (
                        <LoaderCircle size={13} className="animate-spin text-graphite" aria-label={t("research.asking")} />
                      )}
                    </div>
                    {r.answer && (
                      <div className="arrive">
                        <p className="font-book text-[15.5px] leading-[1.45]">{r.answer.text}</p>
                        {r.answer.sources.length > 0 && (
                          <p className="mt-1.5 text-[12px] text-graphite">
                            <span className="sr-only">{t("research.sources")}: </span>
                            {r.answer.sources.map((s, si) => (
                              <span key={s.url}>
                                {si > 0 && ", "}
                                <a
                                  href={s.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="underline decoration-rule underline-offset-2 hover:text-ink hover:decoration-graphite"
                                >
                                  {s.title}
                                </a>
                              </span>
                            ))}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
        className="composer m-3 rounded-[10px] bg-paper px-3 pt-2.5 pb-2 shadow-[0_0_0_1px_var(--color-rule)] focus-within:shadow-[0_0_0_1.5px_var(--color-ink)]"
      >
        <label htmlFor="research-q" className="sr-only">
          {t("research.question")}
        </label>
        <textarea
          id="research-q"
          ref={input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("research.placeholder")}
          rows={2}
          className="block w-full resize-none bg-transparent font-book text-[15.5px] leading-snug placeholder:text-graphite focus:outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask();
            }
          }}
        />
        <div className="mt-1.5 flex items-center gap-1">
          <Menu
            label={t("research.agents")}
            align="left"
            above
            triggerClassName="inline-flex max-w-52 items-center gap-1 rounded-md bg-desk-deep px-2 py-0.5 text-[12.5px] hover:bg-rule aria-expanded:bg-rule"
            trigger={
              <>
                <span className="truncate">{picked.length ? picked.map((a) => a.name).join(", ") : t("research.noAgents")}</span>
                <ChevronDown size={12} className="shrink-0" aria-hidden />
              </>
            }
          >
            {() =>
              available.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={chosen.includes(a.id)}
                  onClick={() => toggle(a.id)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13.5px] hover:bg-desk-deep focus-visible:bg-desk-deep"
                >
                  <Check size={13} className={chosen.includes(a.id) ? "" : "invisible"} aria-hidden />
                  {a.name}
                  {a.local && <span className="ml-auto pl-3 text-[12px] text-graphite">{t("research.local")}</span>}
                </button>
              ))
            }
          </Menu>
          <button
            type="button"
            onClick={() => {
              const s = getSelection();
              if (s) setDraft(s);
              input.current?.focus();
            }}
            aria-label={t("research.useSelection")}
            title={t("research.useSelection")}
            className="rounded-md p-1 text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <TextSelect size={15} aria-hidden />
          </button>
          <button
            type="submit"
            disabled={!draft.trim() || picked.length === 0}
            aria-label={t("research.ask", { count: picked.length })}
            title={t("research.ask", { count: picked.length })}
            className="ml-auto grid size-7 place-items-center rounded-full bg-ink text-paper disabled:opacity-30"
          >
            <ArrowUp size={15} aria-hidden />
          </button>
        </div>
      </form>
    </div>
  );
}
