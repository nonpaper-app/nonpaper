import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search, X } from "lucide-react";
import { findInDocs, replaceInHtml } from "../text/search";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Text documents in binder order. */
  docs: () => { id: string; title: string; html: string }[];
  onReplace: (changes: Record<string, string>) => void;
  onOpen: (docId: string, text: string) => void;
}

/** Find and replace across the whole project, with a preview of every match before anything changes. */
export function SearchDialog({ open, onClose, docs, onReplace, onOpen }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  // Matches the writer unticked: they stay as they are.
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [version, setVersion] = useState(0);
  const [done, setDone] = useState<number | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setDone(null);
      setVersion((v) => v + 1);
    }
    if (!open && d.open) d.close();
  }, [open]);

  const list = useMemo(() => (open ? docs() : []), [open, docs, version]);
  const opts = { caseSensitive, wholeWord };
  const matches = useMemo(
    () => (query ? findInDocs(Object.fromEntries(list.map((d) => [d.id, d.html])), query, opts) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, query, caseSensitive, wholeWord],
  );
  useEffect(() => setSkipped(new Set()), [query, caseSensitive, wholeWord]);
  const byDoc = list.map((d) => ({ ...d, matches: matches.filter((m) => m.docId === d.id) })).filter((d) => d.matches.length);
  const key = (docId: string, index: number) => `${docId}:${index}`;
  const chosen = matches.filter((m) => !skipped.has(key(m.docId, m.index))).length;

  const replaceAll = () => {
    const changes: Record<string, string> = {};
    let count = 0;
    for (const d of byDoc) {
      const only = d.matches.filter((m) => !skipped.has(key(d.id, m.index))).map((m) => m.index);
      if (!only.length) continue;
      const r = replaceInHtml(d.html, query, replacement, { ...opts, only });
      changes[d.id] = r.html;
      count += r.count;
    }
    onReplace(changes);
    setDone(count);
    setVersion((v) => v + 1);
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="search-title"
      className="m-auto h-[min(40rem,90vh)] w-[min(46rem,94vw)] overflow-hidden rounded-xl bg-paper p-0 text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_80px_-30px_rgb(0_0_0/0.6)]"
    >
      <div className="flex flex-col h-full">
        <header className="border-b border-rule p-4">
          <div className="flex items-center">
            <h2 id="search-title" className="font-display text-[20px] font-medium">
              {t("search.title")}
            </h2>
            <button type="button" onClick={onClose} aria-label={t("search.close")} className="ml-auto rounded-md p-1 text-graphite hover:bg-desk-deep hover:text-ink">
              <X size={17} aria-hidden />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-[1fr_1fr] gap-2">
            <label className="relative">
              <span className="sr-only">{t("search.find")}</span>
              <Search size={14} className="absolute top-2 left-2.5 text-graphite" aria-hidden />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDone(null);
                }}
                placeholder={t("search.find")}
                className="w-full rounded-md border border-rule bg-paper py-1 pr-2.5 pl-8 text-[14px] focus:border-ink focus:outline-none"
              />
            </label>
            <label>
              <span className="sr-only">{t("search.replaceWith")}</span>
              <input
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder={t("search.replaceWith")}
                className="w-full rounded-md border border-rule bg-paper px-2.5 py-1 text-[14px] focus:border-ink focus:outline-none"
              />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-[12.5px]">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              {t("search.caseSensitive")}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} />
              {t("search.wholeWord")}
            </label>
            <span className="ml-auto text-graphite" aria-live="polite">
              {done !== null ? t("search.done", { count: done }) : query ? t("search.count", { count: matches.length, docs: byDoc.length }) : ""}
            </span>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
          {byDoc.map((d) => (
            <section key={d.id} className="py-2">
              <h3 className="text-[12.5px] font-semibold">{d.title}</h3>
              <ul>
                {d.matches.map((m) => {
                  const k = key(d.id, m.index);
                  return (
                    <li key={k} className="flex items-start gap-2 py-1">
                      <input
                        type="checkbox"
                        aria-label={t("search.include")}
                        checked={!skipped.has(k)}
                        onChange={() =>
                          setSkipped((s) => {
                            const next = new Set(s);
                            if (next.has(k)) next.delete(k);
                            else next.add(k);
                            return next;
                          })
                        }
                        className="mt-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onOpen(d.id, m.match);
                          onClose();
                        }}
                        className="text-left font-book text-[14.5px] leading-snug text-ink/85 hover:text-ink"
                      >
                        …{m.before}
                        <mark className="rounded-sm bg-yellow-200/70 px-0.5 text-ink">
                          {replacement && !skipped.has(k) ? (
                            <>
                              <s className="text-graphite">{m.match}</s> {replacement}
                            </>
                          ) : (
                            m.match
                          )}
                        </mark>
                        {m.after}…
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <footer className="flex items-center gap-2 border-t border-rule p-3">
          <p className="text-[12px] text-graphite">{t("search.hint")}</p>
          <button
            type="button"
            disabled={!query || chosen === 0}
            onClick={replaceAll}
            className="ml-auto rounded-md bg-ink px-3 py-1.5 text-[13px] font-medium text-paper hover:bg-ink/85 disabled:opacity-30"
          >
            {t("search.replace", { count: chosen })}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
