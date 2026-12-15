import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUp, Check, ChevronDown, LoaderCircle, TextSelect, BookMarked, Image as ImageIcon } from "lucide-react";
import { agents, defaultAgents, sampleQuestion } from "../data/sample";
import { errorKind, type ResearchAnswer, type ResearchErrorKind } from "../ai/research";
import { parseSceneLink } from "../ai/ask";
import { Menu } from "./Menu";

type Answer = { agentId: string; answer: ResearchAnswer | null; error?: ResearchErrorKind; /** What the service said, shown when the error has no plainer name. */ detail?: string; saved: boolean };
type Exchange = { id: number; question: string; answers: Answer[] };

interface Props {
  getSelection: () => string;
  onSave: (agentName: string, question: string, answer: ResearchAnswer) => void;
  /** Agents enabled in Settings. */
  enabledAgents: string[];
  ask: (agentId: string, question: string, signal: AbortSignal) => Promise<ResearchAnswer>;
  /** Opens a passage of the manuscript cited by «your manuscript». */
  onOpenPassage: (docId: string, paragraph: number) => void;
  onSetupAgent: (agentId: string) => void;
  /** Opens the Zotero search in place of the questions. */
  onZotero: () => void;
  /** Opens the reference picture maker. */
  onReference: () => void;
}

// The conversation outlives the tab: switching to Notebook and back keeps it.
let kept: { thread: Exchange[]; draft: string; chosen: string[] | null } = { thread: [], draft: sampleQuestion, chosen: null };

/** Research as a notebook: questions and answers stay in order, you write at the bottom. */
export function ResearchPanel({ getSelection, onSave, enabledAgents, ask: askAgent, onOpenPassage, onSetupAgent, onZotero, onReference }: Props) {
  const { t } = useTranslation();
  const available = agents.filter((a) => enabledAgents.includes(a.id));
  const [thread, setThread] = useState<Exchange[]>(kept.thread);
  const [draft, setDraft] = useState(kept.draft);
  const [chosen, setChosen] = useState<string[]>(kept.chosen ?? defaultAgents.filter((id) => enabledAgents.includes(id)));
  const [openOld, setOpenOld] = useState<number[]>([]);
  const aborts = useRef<AbortController[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    kept = { thread, draft, chosen };
  }, [thread, draft, chosen]);
  useEffect(() => () => aborts.current.forEach((a) => a.abort()), []);

  // Grow the field with the text, up to a few lines.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  const nameOf = (a: { id: string; name: string }) => (a.id === "manuscript" ? t("research.manuscript") : a.id === "custom" ? t("research.custom") : a.name);
  const picked = available.filter((a) => chosen.includes(a.id));
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const ask = () => {
    const question = draft.trim();
    if (!question || picked.length === 0) return;
    const id = Date.now();
    setThread((th) => [...th, { id, question, answers: picked.map((a) => ({ agentId: a.id, answer: null, saved: false })) }]);
    setDraft("");
    setOpenOld([]);
    // Every agent answers on its own time: each answer appears as soon as it arrives.
    const settle = (agentId: string, patch: Partial<Answer>) =>
      setThread((th) =>
        th.map((x) => (x.id !== id ? x : { ...x, answers: x.answers.map((r) => (r.agentId === agentId ? { ...r, ...patch } : r)) })),
      );
    for (const a of picked) {
      const ctrl = new AbortController();
      aborts.current.push(ctrl);
      askAgent(a.id, question, ctrl.signal).then(
        (answer) => settle(a.id, { answer }),
        (e: unknown) => {
          // The provider's own message is for developers: the console keeps it, the writer gets plain words.
          console.warn(`[research] ${a.id}:`, e);
          const kind = errorKind(e);
          settle(a.id, { error: kind, detail: kind === "other" && e instanceof Error ? e.message.slice(0, 200) : undefined });
        },
      );
    }
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: "end" }));
  };

  const save = (ex: Exchange, r: Answer) => {
    if (!r.answer || r.saved) return;
    onSave(nameOf(agents.find((a) => a.id === r.agentId)!), ex.question, r.answer);
    setThread((th) =>
      th.map((x) => (x.id !== ex.id ? x : { ...x, answers: x.answers.map((y) => (y.agentId === r.agentId ? { ...y, saved: true } : y)) })),
    );
  };

  const last = thread.length - 1;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4">
        <button type="button" onClick={onZotero} className="float-right mt-2 ml-2 inline-flex items-center gap-1 text-[12px] text-graphite hover:text-ink">
          <BookMarked size={12} aria-hidden />
          {t("zotero.open")}
        </button>
        <button type="button" onClick={onReference} className="float-right mt-2 ml-2 inline-flex items-center gap-1 text-[12px] text-graphite hover:text-ink">
          <ImageIcon size={12} aria-hidden />
          {t("reference.open")}
        </button>
        {thread.length === 0 ? (
          <p className="max-w-[34ch] pt-2 text-[15.5px] leading-snug text-graphite italic">{t("research.intro")}</p>
        ) : (
          <div className="mb-3" />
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
                className="block w-full border-b border-rule py-2 text-left text-[15px] leading-snug text-graphite italic hover:text-ink"
              >
                {ex.question}
              </button>
            );
          const done = ex.answers.filter((r) => r.answer || r.error).length;
          return (
            <section key={ex.id} aria-label={ex.question} className="pt-2">
              <h3 className="text-[19px] leading-tight font-normal italic">{ex.question}</h3>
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
                      <span className="text-[12.5px] font-semibold">
                        {nameOf(agents.find((a) => a.id === r.agentId)!)}
                        {r.answer && r.answer.by !== "nonpaper" && <span className="ml-1.5 font-normal text-graphite/80">{r.answer.by}</span>}
                      </span>
                      {r.error ? null : r.answer ? (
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
                    {r.error && (
                      <p className="arrive text-[13px] text-graphite">
                        {r.error === "missing-key" ? (
                          <>
                            {t(r.agentId === "ollama" || r.agentId === "manuscript" ? "research.noLocal" : r.agentId === "custom" ? "research.noCustom" : "research.noKey")}{" "}
                            <button type="button" onClick={() => onSetupAgent(r.agentId)} className="underline underline-offset-2 hover:text-ink">
                              {t("research.setup")}
                            </button>
                          </>
                        ) : r.error === "key" ? (
                          <>
                            {t("research.errors.key")}{" "}
                            <button type="button" onClick={() => onSetupAgent(r.agentId)} className="underline underline-offset-2 hover:text-ink">
                              {t("research.errors.checkKey")}
                            </button>
                          </>
                        ) : (
                          t(`research.errors.${r.error}`)
                        )}
                        {r.detail && <span className="mt-1 block break-words font-mono text-[11.5px] opacity-70">{r.detail}</span>}
                      </p>
                    )}
                    {r.answer && (
                      <div className="arrive">
                        {r.answer.text ? (
                          <p className="text-[15.5px] leading-[1.45]">{r.answer.text}</p>
                        ) : (
                          <p className="text-[13px] text-graphite">
                            {r.answer.sources.length ? t("research.passagesOnly") : t("research.notFound")}
                          </p>
                        )}
                        {r.answer.unverified && <p className="mt-1 text-[12px] text-graphite italic">{t("research.unverified")}</p>}
                        {r.answer.sources.length > 0 && (
                          <p className="mt-1.5 text-[12px] text-graphite">
                            <span className="sr-only">{t("research.sources")}: </span>
                            {r.answer.sources.map((s, si) => {
                              const passage = parseSceneLink(s.url);
                              if (passage)
                                return (
                                  <button
                                    key={s.url}
                                    type="button"
                                    onClick={() => onOpenPassage(passage.docId, passage.paragraph)}
                                    className="mt-1 block text-left text-[14px] leading-snug text-ink/85 hover:text-ink"
                                  >
                                    {s.title}
                                  </button>
                                );
                              return (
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
                              );
                            })}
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
          className="block w-full resize-none bg-transparent text-[15.5px] leading-snug placeholder:text-graphite focus:outline-none"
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
                <span className="truncate">{picked.length ? picked.map(nameOf).join(", ") : t("research.noAgents")}</span>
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
                  {nameOf(a)}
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
