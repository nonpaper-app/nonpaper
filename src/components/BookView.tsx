import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Archive, BookImage, BookUp, BookUser, Check, ChevronDown, FileBadge, LoaderCircle, Plus, Send, Trash2, Waves, X } from "lucide-react";
import { CoverPanel } from "./CoverPanel";
import { PublishPanel } from "./PublishPanel";
import type { FileKind, PublishInfo } from "../publish/package";
import type { PrintLayout } from "../export/layout";
import type { CoverDesign } from "../cover/design";
import type { Settings } from "../settings";
import { sceneStats } from "../text/pacing";
import { checkContinuity, type Fact, type Issue } from "../ai/continuity";
import { proposeCharacters, type CharacterProposal } from "../ai/characters";
import { localModelFor } from "../ai/local";
import { summarize, type AiEvent, type AiRole } from "../ai/log";
import type { Submission, SubmissionStatus } from "../project/format";
import { Menu } from "./Menu";

export type BookTab = "rhythm" | "continuity" | "characters" | "cover" | "publish" | "log" | "submissions" | "drawer";
const tabs: { id: BookTab; icon: typeof Waves }[] = [
  { id: "rhythm", icon: Waves },
  { id: "continuity", icon: Check },
  { id: "characters", icon: BookUser },
  { id: "cover", icon: BookImage },
  { id: "publish", icon: BookUp },
  { id: "log", icon: FileBadge },
  { id: "submissions", icon: Send },
  { id: "drawer", icon: Archive },
];

export interface BookScene {
  id: string;
  title: string;
  text: string;
  when?: string;
}

interface Props {
  tab: BookTab;
  onTab: (t: BookTab) => void;
  /** The manuscript's scenes in reading order, read when needed. */
  scenes: () => BookScene[];
  /** Character sheets, as text, with their dates of birth. */
  people: () => { id: string; name: string; born?: string; text: string }[];
  ollamaUrl: string;
  model?: string;
  onSetupAi: () => void;
  onOpen: (docId: string) => void;
  onOpenQuote: (docId: string, quote: string) => void;
  onKeepCharacter: (p: CharacterProposal) => void;
  aiLog: AiEvent[];
  onLog: (e: Omit<AiEvent, "id" | "at">) => void;
  onCertificate: () => Promise<void>;
  submissions: Submission[];
  onSubmissions: (s: Submission[]) => void;
  drawer?: { since: string; until: string };
  onDrawer: (d: { since: string; until: string } | undefined) => void;
  onGalley: () => void;
  title: string;
  author: string;
  cover?: CoverDesign;
  onCover: (c: CoverDesign) => void;
  settings: Settings;
  bookPages: () => Promise<{ pages: number; trim: { width: number; height: number } }>;
  onSetupCover: () => void;
  /** Opens Settings › Connections. */
  onSetupLinks: () => void;
  language: string;
  publish?: PublishInfo;
  onPublish: (p: PublishInfo) => void;
  printLayout?: PrintLayout;
  buildFile: (kind: FileKind) => Promise<Uint8Array>;
}

/** The whole book at once: what can only be seen from above, never by reading one scene. */
export function BookView(props: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <nav aria-label={t("book.label")} className="flex flex-wrap gap-1 border-b border-rule bg-chrome px-4 py-2">
        {tabs.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={props.tab === id ? "page" : undefined}
            onClick={() => props.onTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] ${
              props.tab === id ? "bg-paper font-medium shadow-[0_0_0_1px_var(--color-rule)]" : "text-graphite hover:text-ink"
            }`}
          >
            <Icon size={14} aria-hidden />
            {t(`book.tabs.${id}`)}
          </button>
        ))}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-[52rem]">
          {props.tab === "rhythm" && <Rhythm scenes={props.scenes} onOpen={props.onOpen} />}
          {props.tab === "continuity" && <Continuity {...props} />}
          {props.tab === "characters" && <Characters {...props} />}
          {props.tab === "cover" && (
            <CoverPanel
              title={props.title}
              author={props.author}
              cover={props.cover}
              onCover={props.onCover}
              settings={props.settings}
              bookPages={props.bookPages}
              isbn={props.publish?.isbnPrint}
              onLog={props.onLog}
              onSetup={props.onSetupCover}
            />
          )}
          {props.tab === "publish" && (
            <PublishPanel
              title={props.title}
              author={props.author}
              language={props.language}
              info={props.publish}
              onInfo={props.onPublish}
              cover={props.cover}
              printLayout={props.printLayout}
              build={props.buildFile}
              onCover={() => props.onTab("cover")}
              settings={props.settings}
              onSetupLinks={props.onSetupLinks}
            />
          )}
          {props.tab === "log" && <Log log={props.aiLog} onCertificate={props.onCertificate} />}
          {props.tab === "submissions" && <Submissions list={props.submissions} onChange={props.onSubmissions} />}
          {props.tab === "drawer" && <Drawer drawer={props.drawer} onDrawer={props.onDrawer} onGalley={props.onGalley} />}
        </div>
      </div>
    </div>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="font-display text-[26px] leading-tight font-medium">{children}</h2>;
const Intro = ({ children }: { children: React.ReactNode }) => <p className="mt-2 mb-6 max-w-[62ch] text-[14px] text-graphite">{children}</p>;

/* ---------- Rhythm ---------- */

function Rhythm({ scenes, onOpen }: { scenes: () => BookScene[]; onOpen: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const [table, setTable] = useState(false);
  const rows = useMemo(() => scenes().map((s) => ({ ...s, stats: sceneStats(s.text) })), [scenes]);
  const nf = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });
  const measures = [
    { id: "words", value: (r: (typeof rows)[number]) => r.stats.words, format: (v: number) => nf.format(v) },
    { id: "sentence", value: (r: (typeof rows)[number]) => r.stats.avgSentence, format: (v: number) => nf.format(v) },
    { id: "dialogue", value: (r: (typeof rows)[number]) => r.stats.dialogueShare * 100, format: (v: number) => `${nf.format(v)}%` },
  ] as const;

  return (
    <section>
      <H>{t("book.rhythm.title")}</H>
      <Intro>{t("book.rhythm.intro")}</Intro>
      {rows.length === 0 ? (
        <p className="font-book text-graphite italic">{t("book.noScenes")}</p>
      ) : (
        <>
          <div className="mb-4 flex justify-end">
            <button type="button" aria-pressed={table} onClick={() => setTable(!table)} className="rounded-md border border-rule px-2.5 py-1 text-[12.5px] hover:border-graphite">
              {table ? t("book.rhythm.showChart") : t("book.rhythm.showTable")}
            </button>
          </div>
          {table ? (
            <table className="w-full text-[13px] tabular-nums">
              <thead className="text-left text-graphite">
                <tr className="border-b border-rule">
                  <th className="py-1.5 font-medium">{t("book.rhythm.scene")}</th>
                  {measures.map((m) => (
                    <th key={m.id} className="py-1.5 text-right font-medium">
                      {t(`book.rhythm.${m.id}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-rule/60">
                    <td className="py-1.5">
                      <button type="button" onClick={() => onOpen(r.id)} className="text-left hover:underline">
                        {r.title}
                      </button>
                    </td>
                    {measures.map((m) => (
                      <td key={m.id} className="py-1.5 text-right">
                        {m.format(m.value(r))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            // One small chart per measure, scenes in reading order on the same x: never two scales on one axis.
            measures.map((m) => {
              const max = Math.max(1, ...rows.map(m.value));
              const avg = rows.reduce((n, r) => n + m.value(r), 0) / rows.length;
              return (
                <figure key={m.id} className="mb-7">
                  <figcaption className="mb-1.5 flex items-baseline gap-2 text-[13px]">
                    <span className="font-semibold">{t(`book.rhythm.${m.id}`)}</span>
                    <span className="text-graphite">{t("book.rhythm.average", { value: m.format(avg) })}</span>
                  </figcaption>
                  <div className="flex h-24 items-end gap-[2px] border-b border-rule" role="list">
                    {rows.map((r) => {
                      const v = m.value(r);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          role="listitem"
                          onClick={() => onOpen(r.id)}
                          title={`${r.title}: ${m.format(v)}`}
                          aria-label={`${r.title}: ${m.format(v)}`}
                          className="group flex h-full max-w-10 min-w-[6px] flex-1 items-end"
                        >
                          <span
                            className="block w-full rounded-t-[4px] bg-ink/75 group-hover:bg-ink group-focus-visible:bg-ink"
                            style={{ height: `${Math.max(v > 0 ? 2 : 0, (v / max) * 100)}%` }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </figure>
              );
            })
          )}
          {!table && (
            <p className="text-[12.5px] text-graphite">{t("book.rhythm.hint")}</p>
          )}
        </>
      )}
    </section>
  );
}

/* ---------- Long AI jobs: model, progress, cancel ---------- */

function useJob(ollamaUrl: string, model: string | undefined) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const run = async <T,>(job: (m: string, signal: AbortSignal, onProgress: (d: number, n: number) => void) => Promise<T>): Promise<T | null> => {
    setError(null);
    setBusy(true);
    try {
      const name = await localModelFor(ollamaUrl, model, "advisor");
      if (!name) {
        setError("no-model");
        return null;
      }
      abort.current = new AbortController();
      return await job(name, abort.current.signal, (done, total) => setProgress({ done, total }));
    } catch (e) {
      if (!abort.current?.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };
  return { busy, progress, error, run, cancel: () => abort.current?.abort() };
}

function JobBar(p: { busy: boolean; progress: { done: number; total: number } | null; error: string | null; label: string; onRun: () => void; onCancel: () => void; onSetupAi: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mb-6">
      <button
        type="button"
        onClick={p.busy ? p.onCancel : p.onRun}
        className="inline-flex items-center gap-1.5 rounded-md bg-pencil-blue px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-pencil-blue/90"
      >
        {p.busy && <LoaderCircle size={14} className="animate-spin" aria-hidden />}
        {p.busy ? t("proof.run.cancel") : p.label}
      </button>
      <span className="ml-3 text-[12.5px] text-graphite" aria-live="polite">
        {p.busy && p.progress && t("book.progress", { done: Math.min(p.progress.done + 1, p.progress.total), total: p.progress.total })}
      </span>
      {p.error && (
        <div className="mt-3 max-w-[60ch] rounded-md bg-red-wash/60 p-2.5 text-[13px]">
          {p.error === "no-model" ? (
            <>
              {t("proof.run.noModel")}{" "}
              <button type="button" onClick={p.onSetupAi} className="underline underline-offset-2">
                {t("proof.run.setup")}
              </button>
            </>
          ) : (
            t("proof.run.error", { error: p.error })
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Continuity ---------- */

// Results and extracted facts outlive the tab: rereading a whole book is slow.
const continuityKept: { issues: Issue[] | null; cache: Map<string, Fact[]>; dismissed: Set<string> } = { issues: null, cache: new Map(), dismissed: new Set() };

function Continuity(p: Props) {
  const { t, i18n } = useTranslation();
  const job = useJob(p.ollamaUrl, p.model);
  const [issues, setIssues] = useState<Issue[] | null>(continuityKept.issues);
  const [, force] = useState(0);
  const titleOf = (id: string) => p.scenes().find((s) => s.id === id)?.title ?? p.people().find((x) => x.id === id)?.name ?? id;

  const run = async () => {
    const people = p.people();
    const docs = [...people.map((x) => ({ id: x.id, title: x.name, text: x.text })), ...p.scenes()];
    const found = await job.run((model, signal, onProgress) =>
      checkContinuity({
        docs,
        people: people.map((x) => ({ name: x.name, born: x.born })),
        notesLang: i18n.language,
        ollamaUrl: p.ollamaUrl,
        model,
        signal,
        onProgress,
        cache: continuityKept.cache,
        describeAge: (o) => t("book.continuity.age", o),
      }).then((r) => ({ r, model })),
    );
    if (!found) return;
    continuityKept.issues = found.r;
    setIssues(found.r);
    p.onLog({ role: "continuity", by: found.model, what: t("book.continuity.logged", { count: found.r.length }), outcome: "proposed" });
  };

  const open = (issues ?? []).filter((i) => !continuityKept.dismissed.has(i.id));
  return (
    <section>
      <H>{t("book.continuity.title")}</H>
      <Intro>{t("book.continuity.intro")}</Intro>
      <JobBar {...job} label={t("book.continuity.run")} onRun={() => void run()} onCancel={job.cancel} onSetupAi={p.onSetupAi} />
      {issues && open.length === 0 && <p className="font-book text-[16px] text-graphite italic">{t("book.continuity.none")}</p>}
      <ul className="space-y-4">
        {open.map((i) => (
          <li key={i.id} className="border-l-2 border-pencil-blue pl-3">
            <p className="text-[12.5px] font-semibold text-pencil-blue">
              {i.who}
              {i.computed && <span className="font-normal text-graphite"> · {t("book.continuity.computed")}</span>}
            </p>
            <p className="mt-0.5 font-book text-[15.5px] leading-snug">{i.text}</p>
            <ul className="mt-1.5 space-y-0.5">
              {i.refs.map((r, k) => (
                <li key={k}>
                  <button type="button" onClick={() => p.onOpenQuote(r.docId, r.quote)} className="text-left text-[13px] text-graphite hover:text-ink">
                    «{r.quote}» <span className="text-graphite/80">({titleOf(r.docId)})</span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => {
                continuityKept.dismissed.add(i.id);
                force((n) => n + 1);
              }}
              className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-graphite hover:text-ink"
            >
              <X size={12} aria-hidden />
              {t("book.continuity.dismiss")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Characters ---------- */

const charactersKept: { list: CharacterProposal[] | null; gone: Set<string> } = { list: null, gone: new Set() };

function Characters(p: Props) {
  const { t } = useTranslation();
  const job = useJob(p.ollamaUrl, p.model);
  const [list, setList] = useState<CharacterProposal[] | null>(charactersKept.list);
  const [, force] = useState(0);
  const titleOf = (id: string) => p.scenes().find((s) => s.id === id)?.title ?? id;

  const run = async () => {
    const r = await job.run((model, signal, onProgress) =>
      proposeCharacters({ docs: p.scenes(), existing: p.people().map((x) => x.name), ollamaUrl: p.ollamaUrl, model, signal, onProgress }).then((list) => ({ list, model })),
    );
    if (!r) return;
    charactersKept.list = r.list;
    charactersKept.gone.clear();
    setList(r.list);
    p.onLog({ role: "characters", by: r.model, what: t("book.characters.logged", { count: r.list.length }), outcome: "proposed" });
  };
  const settle = (c: CharacterProposal, keep: boolean) => {
    charactersKept.gone.add(c.id);
    force((n) => n + 1);
    if (keep) p.onKeepCharacter(c);
    p.onLog({ role: "characters", by: "nonpaper", what: c.name, outcome: keep ? "kept" : "discarded" });
  };
  const open = (list ?? []).filter((c) => !charactersKept.gone.has(c.id));

  return (
    <section>
      <H>{t("book.characters.title")}</H>
      <Intro>{t("book.characters.intro")}</Intro>
      <JobBar {...job} label={t("book.characters.run")} onRun={() => void run()} onCancel={job.cancel} onSetupAi={p.onSetupAi} />
      {list && open.length === 0 && <p className="font-book text-[16px] text-graphite italic">{t("book.characters.none")}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {open.map((c) => (
          <li key={c.id} className="rounded-md bg-paper p-3 shadow-[0_0_0_1px_var(--color-rule)]">
            <p className="font-display text-[18px] font-medium">{c.name}</p>
            {c.aliases.length > 0 && <p className="text-[12.5px] text-graphite">{t("book.characters.aliases", { names: c.aliases.join(", ") })}</p>}
            <p className="text-[12.5px] text-graphite">
              {t("book.characters.first", { scene: titleOf(c.firstDoc) })} · {t("book.characters.scenes", { count: c.scenes })}
            </p>
            {c.quotes.length > 0 && (
              <ul className="mt-2 space-y-1">
                {c.quotes.map((q, i) => (
                  <li key={i} className="font-book text-[14.5px] leading-snug">
                    «{q.quote}»
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => settle(c, true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-[12.5px] font-medium text-paper hover:bg-ink/85"
              >
                <Plus size={13} aria-hidden />
                {t("book.characters.keep")}
              </button>
              <button type="button" onClick={() => settle(c, false)} className="rounded-md border border-rule px-2.5 py-1 text-[12.5px] hover:border-graphite">
                {t("book.characters.discard")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- AI log and authorship statement ---------- */

function Log({ log, onCertificate }: { log: AiEvent[]; onCertificate: () => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const s = summarize(log);
  const [making, setMaking] = useState(false);
  const df = new Intl.DateTimeFormat(i18n.language, { dateStyle: "short", timeStyle: "short" });
  return (
    <section>
      <H>{t("book.log.title")}</H>
      <Intro>{t("book.log.intro")}</Intro>
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: "total", v: s.total },
          { k: "corrections", v: s.corrections.proposed },
          { k: "accepted", v: s.corrections.accepted },
          { k: "written", v: 0 },
        ].map((x) => (
          <div key={x.k} className="rounded-md bg-paper p-3 shadow-[0_0_0_1px_var(--color-rule)]">
            <dt className="text-[12px] text-graphite">{t(`book.log.stats.${x.k}`)}</dt>
            <dd className="font-display text-[26px] tabular-nums">{x.v}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        disabled={making}
        onClick={async () => {
          setMaking(true);
          try {
            await onCertificate();
          } finally {
            setMaking(false);
          }
        }}
        className="mb-8 inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-ink/85 disabled:opacity-50"
      >
        {making ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <FileBadge size={14} aria-hidden />}
        {t("book.log.certificate")}
      </button>
      {log.length === 0 ? (
        <p className="font-book text-[16px] text-graphite italic">{t("book.log.empty")}</p>
      ) : (
        <table className="w-full text-[13px]">
          <thead className="text-left text-graphite">
            <tr className="border-b border-rule">
              <th className="py-1.5 font-medium">{t("book.log.when")}</th>
              <th className="py-1.5 font-medium">{t("book.log.role")}</th>
              <th className="py-1.5 font-medium">{t("book.log.what")}</th>
              <th className="py-1.5 font-medium">{t("book.log.outcome")}</th>
            </tr>
          </thead>
          <tbody>
            {[...log].reverse().slice(0, 300).map((e) => (
              <tr key={e.id} className="border-b border-rule/60 align-top">
                <td className="py-1.5 pr-3 whitespace-nowrap text-graphite tabular-nums">{df.format(new Date(e.at))}</td>
                <td className="py-1.5 pr-3">
                  {t(`book.log.roles.${e.role as AiRole}`)}
                  <span className="block text-[11.5px] text-graphite">{e.by}</span>
                </td>
                <td className="py-1.5 pr-3">{e.what}</td>
                <td className="py-1.5">{t(`book.log.outcomes.${e.outcome}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/* ---------- Submissions ---------- */

const statuses: SubmissionStatus[] = ["waiting", "requested", "rejected", "accepted", "silent", "withdrawn"];
const kinds: Submission["kind"][] = ["publisher", "agent", "competition", "other"];

function Submissions({ list, onChange }: { list: Submission[]; onChange: (s: Submission[]) => void }) {
  const { t } = useTranslation();
  const patch = (id: string, p: Partial<Submission>) => onChange(list.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const today = new Date().toISOString().slice(0, 10);
  const add = () =>
    onChange([...list, { id: `sub-${Date.now().toString(36)}`, to: "", kind: "publisher", what: t("book.submissions.defaultWhat"), sent: today, status: "waiting" }]);
  const waiting = list.filter((s) => s.status === "waiting").length;
  const input = "w-full rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-rule focus:border-ink focus:outline-none";

  const pick = <T extends string>(value: T, values: T[], label: string, prefix: string, onPick: (v: T) => void) => (
    <Menu
      label={label}
      align="left"
      triggerClassName="inline-flex items-center gap-1 whitespace-nowrap rounded px-1 py-0.5 hover:bg-desk-deep"
      trigger={
        <>
          {t(`${prefix}.${value}` as string)}
          <ChevronDown size={11} aria-hidden />
        </>
      }
    >
      {(close) =>
        values.map((v) => (
          <button
            key={v}
            type="button"
            role="menuitemradio"
            aria-checked={v === value}
            onClick={() => {
              onPick(v);
              close();
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13.5px] hover:bg-desk-deep focus-visible:bg-desk-deep"
          >
            <Check size={13} className={v === value ? "" : "invisible"} aria-hidden />
            {t(`${prefix}.${v}` as string)}
          </button>
        ))
      }
    </Menu>
  );

  return (
    <section>
      <H>{t("book.submissions.title")}</H>
      <Intro>{t("book.submissions.intro")}</Intro>
      <div className="mb-4 flex items-center gap-3">
        <button type="button" onClick={add} className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-ink/85">
          <Plus size={14} aria-hidden />
          {t("book.submissions.add")}
        </button>
        {list.length > 0 && <span className="text-[13px] text-graphite">{t("book.submissions.summary", { count: list.length, waiting })}</span>}
      </div>
      {list.length === 0 ? (
        <p className="font-book text-[16px] text-graphite italic">{t("book.submissions.empty")}</p>
      ) : (
        <table className="w-full text-[13px]">
          <thead className="text-left text-graphite">
            <tr className="border-b border-rule">
              <th className="py-1.5 font-medium">{t("book.submissions.to")}</th>
              <th className="py-1.5 font-medium">{t("book.submissions.kind")}</th>
              <th className="py-1.5 font-medium">{t("book.submissions.what")}</th>
              <th className="py-1.5 font-medium">{t("book.submissions.sent")}</th>
              <th className="py-1.5 font-medium">{t("book.submissions.status")}</th>
              <th className="py-1.5 font-medium">{t("book.submissions.answered")}</th>
              <th className="py-1.5 font-medium">{t("book.submissions.notes")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} className="border-b border-rule/60 align-top">
                <td className="py-1 pr-1">
                  <input aria-label={t("book.submissions.to")} value={s.to} placeholder={t("book.submissions.toPlaceholder")} onChange={(e) => patch(s.id, { to: e.target.value })} className={input} />
                </td>
                <td className="py-1 pr-1">{pick(s.kind, kinds, t("book.submissions.kind"), "book.submissions.kinds", (kind) => patch(s.id, { kind }))}</td>
                <td className="py-1 pr-1">
                  <input aria-label={t("book.submissions.what")} value={s.what} onChange={(e) => patch(s.id, { what: e.target.value })} className={input} />
                </td>
                <td className="py-1 pr-1">
                  <input type="date" aria-label={t("book.submissions.sent")} value={s.sent} onChange={(e) => patch(s.id, { sent: e.target.value })} className={`${input} tabular-nums`} />
                </td>
                <td className="py-1 pr-1">
                  {pick(s.status, statuses, t("book.submissions.status"), "book.submissions.statuses", (status) =>
                    patch(s.id, { status, ...(status !== "waiting" && !s.answered ? { answered: today } : {}) }),
                  )}
                </td>
                <td className="py-1 pr-1">
                  <input
                    type="date"
                    aria-label={t("book.submissions.answered")}
                    value={s.answered ?? ""}
                    onChange={(e) => patch(s.id, { answered: e.target.value || undefined })}
                    className={`${input} tabular-nums`}
                  />
                </td>
                <td className="py-1 pr-1">
                  <input aria-label={t("book.submissions.notes")} value={s.notes ?? ""} onChange={(e) => patch(s.id, { notes: e.target.value })} className={input} />
                </td>
                <td className="py-1">
                  <button
                    type="button"
                    onClick={() => onChange(list.filter((x) => x.id !== s.id))}
                    aria-label={t("book.submissions.delete")}
                    title={t("book.submissions.delete")}
                    className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink"
                  >
                    <Trash2 size={13} aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/* ---------- The drawer ---------- */

function Drawer({ drawer, onDrawer, onGalley }: { drawer?: { since: string; until: string }; onDrawer: (d: { since: string; until: string } | undefined) => void; onGalley: () => void }) {
  const { t, i18n } = useTranslation();
  const [days, setDays] = useState(21);
  const df = new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" });
  const now = new Date();
  const closed = drawer && new Date(drawer.until) > now;
  return (
    <section>
      <H>{t("book.drawer.title")}</H>
      <Intro>{t("book.drawer.intro")}</Intro>
      {closed ? (
        <div className="space-y-3">
          <p className="font-book text-[17px]">{t("book.drawer.closedUntil", { date: df.format(new Date(drawer.until)) })}</p>
          <button type="button" onClick={() => onDrawer(undefined)} className="rounded-md border border-rule px-3 py-1.5 text-[13px] hover:border-graphite">
            {t("book.drawer.openNow")}
          </button>
        </div>
      ) : drawer ? (
        <div className="space-y-3">
          <p className="font-book text-[17px]">{t("book.drawer.ready", { date: df.format(new Date(drawer.since)) })}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onGalley} className="rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-ink/85">
              {t("book.drawer.readGalley")}
            </button>
            <button type="button" onClick={() => onDrawer(undefined)} className="rounded-md border border-rule px-3 py-1.5 text-[13px] hover:border-graphite">
              {t("book.drawer.backToWork")}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold">{t("book.drawer.howLong")}</legend>
            <div className="flex flex-wrap gap-1.5">
              {[7, 14, 21, 42].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={days === d}
                  onClick={() => setDays(d)}
                  className={`rounded-full border px-3 py-0.5 text-[13px] ${days === d ? "border-ink bg-ink text-paper" : "border-rule hover:border-graphite"}`}
                >
                  {t("book.drawer.days", { count: d })}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            onClick={() => onDrawer({ since: now.toISOString(), until: new Date(now.getTime() + days * 86_400_000).toISOString() })}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-ink/85"
          >
            <Archive size={14} aria-hidden />
            {t("book.drawer.close")}
          </button>
          <p className="text-[13px] text-graphite">
            {t("book.drawer.orNow")}{" "}
            <button type="button" onClick={onGalley} className="underline underline-offset-2 hover:text-ink">
              {t("book.drawer.readGalley")}
            </button>
          </p>
        </div>
      )}
    </section>
  );
}
