import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useLists, type ListItem } from "../project/lists";
import { commentTexts, findInDocs, findInText, queryError, replaceInHtml, textFormats, type Match, type TextFormat } from "../text/search";
import { Menu } from "./Menu";

/** An item of the project, with all that can be searched. */
export interface SearchDoc {
  id: string;
  title: string;
  /** Empty for items that are not text (folders, pictures). */
  html: string;
  synopsis?: string;
  notes?: string;
  status?: string;
  label?: string;
  keywords?: string[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** The project's items in binder order. */
  docs: () => SearchDoc[];
  /** The project's text styles, to find what uses one. */
  styles: { id: string; name: string; kind: "paragraph" | "character" }[];
  onReplace: (changes: Record<string, string>) => void;
  /** `text`: the words found in the text; absent when the match is in the title, the synopsis or the notes. */
  onOpen: (docId: string, text?: string) => void;
}

const scopes = ["text", "titles", "synopsis", "notes", "comments"] as const;
type Scope = (typeof scopes)[number];
/** Beyond this many lines the list would only slow the window down. */
const SHOWN = 500;

/** Find across the whole project, and replace in the text with a preview of every match before anything changes. */
export function SearchDialog({ open, onClose, docs, styles, onReplace, onOpen }: Props) {
  const { t } = useTranslation();
  const lists = useLists();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const [where, setWhere] = useState<Set<Scope>>(new Set(["text"]));
  const [only, setOnly] = useState<{ status?: string; label?: string; keyword?: string }>({});
  const [format, setFormat] = useState<TextFormat | undefined>(undefined);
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

  const list = useMemo(
    () =>
      open
        ? docs().filter(
            (d) => (!only.status || d.status === only.status) && (!only.label || d.label === only.label) && (!only.keyword || d.keywords?.includes(only.keyword)),
          )
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, docs, version, only],
  );
  const opts = { caseSensitive, wholeWord, regex, ...(format && { format }) };
  const wrong = queryError(query, opts);
  const matches = useMemo(
    () => ((query || format) && !wrong && where.has("text") ? findInDocs(Object.fromEntries(list.map((d) => [d.id, d.html])), query, opts) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, query, caseSensitive, wholeWord, regex, where, format],
  );
  // Titles, synopses, notes and comments: found and opened, never replaced.
  const others = useMemo(() => {
    const out: { docId: string; scope: Scope; hit: Pick<Match, "before" | "match" | "after"> }[] = [];
    // A look is only in the text.
    if (!query || wrong || format) return out;
    for (const d of list) {
      const look = (scope: Scope, texts: string[]) => {
        if (where.has(scope)) for (const text of texts) for (const hit of findInText(text, query, opts)) out.push({ docId: d.id, scope, hit });
      };
      look("titles", [d.title]);
      look("synopsis", [d.synopsis ?? ""]);
      look("notes", [d.notes ?? ""]);
      if (where.has("comments")) look("comments", commentTexts(d.html));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, query, caseSensitive, wholeWord, regex, where, format]);
  useEffect(() => setSkipped(new Set()), [query, caseSensitive, wholeWord, regex, only, where, format]);
  const key = (docId: string, index: number) => `${docId}:${index}`;
  const byDoc = useMemo(() => {
    const inText = new Map<string, Match[]>();
    for (const m of matches) inText.set(m.docId, [...(inText.get(m.docId) ?? []), m]);
    const outside = new Map<string, typeof others>();
    for (const o of others) outside.set(o.docId, [...(outside.get(o.docId) ?? []), o]);
    return list.map((d) => ({ ...d, matches: inText.get(d.id) ?? [], others: outside.get(d.id) ?? [] })).filter((d) => d.matches.length || d.others.length);
  }, [list, matches, others]);
  const total = matches.length + others.length;
  const chosen = matches.filter((m) => !skipped.has(key(m.docId, m.index))).length;
  let room = SHOWN;
  const visible = byDoc.flatMap((d) => {
    if (room <= 0) return [];
    const others = d.others.slice(0, room);
    room -= others.length;
    const inText = d.matches.slice(0, Math.max(0, room));
    room -= inText.length;
    return [{ ...d, others, matches: inText }];
  });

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

  const toggle = (s: Scope) =>
    setWhere((w) => {
      const next = new Set(w);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next.size ? next : w;
    });
  const filter = (name: "status" | "label" | "keyword", items: ListItem[]) => {
    const current = items.find((i) => i.id === only[name]);
    if (!items.length) return null;
    return (
      <Menu
        label={t(`search.filters.${name}`)}
        align="left"
        triggerClassName={`inline-flex max-w-44 items-center gap-1 rounded-md px-2 py-0.5 text-[12.5px] hover:bg-desk-deep ${current ? "bg-desk-deep font-medium" : "text-graphite"}`}
        trigger={
          <>
            <span className="truncate">{current?.name ?? t(`search.filters.${name}`)}</span>
            <ChevronDown size={12} className="shrink-0" aria-hidden />
          </>
        }
      >
        {(close) => (
          <div className="max-h-64 w-52 overflow-y-auto">
            {[undefined, ...items].map((i) => (
              <button
                key={i?.id ?? ""}
                type="button"
                role="menuitemradio"
                aria-checked={only[name] === i?.id}
                onClick={() => {
                  setOnly((o) => ({ ...o, [name]: i?.id }));
                  close();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none"
              >
                {i?.color && <span className="size-2.5 shrink-0 rounded-sm" style={{ background: i.color }} aria-hidden />}
                <span className="flex-1 truncate">{i?.name ?? t("search.filters.any")}</span>
                {only[name] === i?.id && <Check size={13} aria-hidden />}
              </button>
            ))}
          </div>
        )}
      </Menu>
    );
  };

  const looks: { id: TextFormat; name: string }[] = [
    ...textFormats.map((f) => ({ id: f as TextFormat, name: t(`search.formats.${f}`) })),
    // Plain body text is everything else: not something to look for.
    ...styles.filter((s) => s.id !== "body").map((s) => ({ id: `${s.kind === "character" ? "cstyle" : "style"}:${s.id}` as TextFormat, name: t("search.styleNamed", { name: s.name }) })),
  ];
  const look = looks.find((l) => l.id === format);
  const formatMenu = (
    <Menu
      label={t("search.format")}
      align="left"
      triggerClassName={`inline-flex max-w-52 items-center gap-1 rounded-md px-2 py-0.5 text-[12.5px] hover:bg-desk-deep ${look ? "bg-desk-deep font-medium" : "text-graphite"}`}
      trigger={
        <>
          <span className="truncate">{look?.name ?? t("search.format")}</span>
          <ChevronDown size={12} className="shrink-0" aria-hidden />
        </>
      }
    >
      {(close) => (
        <div className="max-h-64 w-56 overflow-y-auto">
          {[undefined, ...looks].map((l) => (
            <button
              key={l?.id ?? ""}
              type="button"
              role="menuitemradio"
              aria-checked={format === l?.id}
              onClick={() => {
                setFormat(l?.id);
                if (l) setWhere((w) => new Set([...w, "text"]));
                setDone(null);
                close();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none"
            >
              <span className="flex-1 truncate">{l?.name ?? t("search.anyFormat")}</span>
              {format === l?.id && <Check size={13} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </Menu>
  );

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
            <h2 id="search-title" className="text-[20px] font-medium">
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
                disabled={!where.has("text")}
                className="disabled:opacity-40 w-full rounded-md border border-rule bg-paper px-2.5 py-1 text-[14px] focus:border-ink focus:outline-none"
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
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={regex} onChange={(e) => setRegex(e.target.checked)} />
              {t("search.regex")}
            </label>
            <span className="ml-auto text-graphite" aria-live="polite">
              {done !== null ? t("search.done", { count: done }) : (query || format) && !wrong ? t("search.count", { count: total, docs: byDoc.length }) : ""}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <div role="group" aria-label={t("search.where")} className="flex flex-wrap rounded-lg bg-desk-deep p-0.5">
              {scopes.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={where.has(s)}
                  onClick={() => toggle(s)}
                  className={`rounded-md px-2 py-0.5 text-[12.5px] ${where.has(s) ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"}`}
                >
                  {t(`search.scopes.${s}`)}
                </button>
              ))}
            </div>
            {formatMenu}
            {filter("status", lists.statuses)}
            {filter("label", lists.labels)}
            {filter("keyword", lists.keywords)}
          </div>
          {wrong && (
            <p role="alert" className="mt-2 text-[12.5px] text-pencil-red">
              {t("search.badRegex", { message: wrong })}
            </p>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
          {visible.map((d) => (
            <section key={d.id} className="py-2">
              <h3 className="text-[12.5px] font-semibold">{d.title}</h3>
              <ul>
                {d.others.map(({ scope, hit }, i) => (
                  <li key={`${scope}${i}`} className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        onOpen(d.id);
                        onClose();
                      }}
                      className="text-left text-[14.5px] leading-snug text-ink/85 hover:text-ink"
                    >
                      <span className="mr-1.5 text-[12px] text-graphite">{t(`search.scopes.${scope}`)}</span>
                      {hit.before}
                      <mark className="rounded-sm bg-yellow-200/70 px-0.5 text-ink">{hit.match}</mark>
                      {hit.after}
                    </button>
                  </li>
                ))}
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
                        className="text-left text-[14.5px] leading-snug text-ink/85 hover:text-ink"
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
          {total > SHOWN && <p className="py-2 text-[12.5px] text-graphite">{t("search.more", { shown: SHOWN })}</p>}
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
