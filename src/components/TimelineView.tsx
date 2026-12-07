import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Archive, ArchiveRestore, Check, GitBranch, Plus, Trash2, X } from "lucide-react";
import type { BinderNode, SceneStatus } from "../data/sample";
import {
  hasTime,
  parseWhen,
  plotColors,
  plotHex,
  type Plotline,
  type Timeline,
  type WhatIf,
  type WhatIfCard,
} from "../timeline/types";

const SPINE = 28; // px of the column that holds the story's line
const STOP = 24; // px from the top of a row to its dot, level with the card title

const statusDot: Record<SceneStatus, string> = {
  todo: "border border-graphite/60",
  draft: "border border-graphite bg-[linear-gradient(90deg,var(--color-graphite)_50%,transparent_50%)]",
  revision: "bg-pencil-red",
  final: "bg-ink",
};

interface Scene {
  node: BinderNode;
  chapter: string;
  /** Position in the manuscript, from 1. */
  n: number;
}

type Selection =
  | { type: "scene"; id: string }
  | { type: "whatIf"; id: string }
  | { type: "card"; whatIf: string; id: string }
  | null;

interface Props {
  manuscript: BinderNode[];
  timeline: Timeline;
  onTimeline: (update: (t: Timeline) => Timeline) => void;
  onScene: (id: string, patch: Partial<BinderNode>) => void;
  onOpen: (id: string) => void;
  /** Turns the branch's cards into scenes after the scene it starts from. */
  onAdopt: (whatIf: WhatIf) => void;
}

/** What a branch puts in one row: its question (on the row of the scene it forks from), a card, or the add button. */
type BranchCell = { kind: "question" } | { kind: "card"; card: WhatIfCard } | { kind: "add" };

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * The timeline, read top to bottom: one line for the story, one dot per scene, the date beside it.
 * Plotlines are the colours of the cards; clicking one in the bar picks out its scenes.
 * "Story" lists the scenes in reading order, "Chronology" in the order they happen, and the cards slide
 * between the two. A "What if…?" leaves its scene on a curve and runs alongside the story, dashed.
 */
export function TimelineView({ manuscript, timeline, onTimeline, onScene, onOpen, onAdopt }: Props) {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<"story" | "chrono">("story");
  const [sel, setSel] = useState<Selection>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmAdopt, setConfirmAdopt] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const [moving, setMoving] = useState(false);
  const [forks, setForks] = useState<{ id: string; d: string }[]>([]);
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const dayFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "long", year: "numeric" }), [i18n.language]);
  const shortFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short" }), [i18n.language]);
  const timeFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: "2-digit", minute: "2-digit" }), [i18n.language]);

  /* ---------- Scenes and their order ---------- */

  const scenes = useMemo(() => {
    const out: Scene[] = [];
    const walk = (list: BinderNode[], chapter: string) =>
      list.forEach((n) => {
        if (n.kind === "scene") out.push({ node: n, chapter, n: out.length + 1 });
        else if (n.kind === "folder") walk(n.children ?? [], n.title);
      });
    walk(manuscript, "");
    return out;
  }, [manuscript]);

  const ordered = useMemo(() => {
    if (mode === "story") return scenes;
    // Dated scenes in story-time order; the undated ones keep their place at the end.
    return [...scenes].sort((a, b) => {
      const wa = a.node.when, wb = b.node.when;
      if (wa && wb) return wa < wb ? -1 : wa > wb ? 1 : a.n - b.n;
      return wa ? -1 : wb ? 1 : a.n - b.n;
    });
  }, [scenes, mode]);
  const indexOf = new Map(ordered.map((s, i) => [s.node.id, i]));
  const last = ordered.length - 1;

  const lines = timeline.plotlines;
  const lineIds = new Set(lines.map((l) => l.id));
  const linesOf = (n: BinderNode) => (n.plotlines ?? []).filter((id) => lineIds.has(id));
  const focused = focus && lineIds.has(focus) ? focus : null;

  const groupOf = (s: Scene) => (mode === "story" ? s.chapter : s.node.when ? dayFmt.format(parseWhen(s.node.when)!) : t("timeline.undated"));

  /* ---------- Branches: two columns each (their line, their cards), starting level with their scene ---------- */

  const branches = timeline.whatIfs.filter((w) => indexOf.has(w.from) && (showArchived || !w.archived));
  const archivedCount = timeline.whatIfs.filter((w) => w.archived).length;
  const cellAt: Map<string, BranchCell>[] = [];
  let rowCount = ordered.length;
  for (const w of branches) {
    const f = indexOf.get(w.from)!;
    const put = (row: number, cell: BranchCell) => {
      (cellAt[row] ??= new Map()).set(w.id, cell);
      rowCount = Math.max(rowCount, row + 1);
    };
    put(f, { kind: "question" });
    w.cards.forEach((card, i) => put(f + 1 + i, { kind: "card", card }));
    if (!w.archived) put(f + 1 + w.cards.length, { kind: "add" });
  }
  // The rows a branch's dashed line runs through: from its first card to its last.
  const lastCard = new Map(branches.map((w) => [w.id, indexOf.get(w.from)! + w.cards.length]));

  /* ---------- Sliding between story and chronology ---------- */

  const measure = () => {
    const m = new Map<string, DOMRect>();
    wrap.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => m.set(el.dataset.flip!, el.getBoundingClientRect()));
    return m;
  };
  const switchMode = (m: "story" | "chrono") => {
    if (m === mode) return;
    if (!reduce) {
      before.current = measure();
      setMoving(true);
    }
    setMode(m);
  };
  useLayoutEffect(() => {
    const old = before.current;
    if (!old) return;
    before.current = null;
    let i = 0;
    wrap.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => {
      const o = old.get(el.dataset.flip!);
      const n = el.getBoundingClientRect();
      if (o && (o.left !== n.left || o.top !== n.top))
        el.animate([{ transform: `translate(${o.left - n.left}px, ${o.top - n.top}px)` }, { transform: "none" }], {
          duration: 700,
          delay: Math.min(i++ * 30, 240),
          easing: "cubic-bezier(.2,.75,.1,1)",
          fill: "backwards",
        });
    });
    const id = window.setTimeout(() => setMoving(false), 900);
    return () => window.clearTimeout(id);
  }, [mode]);

  // The forks: a curve from the right edge of the scene to the first dot of its branch.
  useLayoutEffect(() => {
    const box = wrap.current;
    if (!box) return;
    const r = box.getBoundingClientRect();
    const next: { id: string; d: string }[] = [];
    for (const w of branches) {
      const a = box.querySelector<HTMLElement>(`[data-scene="${w.from}"]`);
      const b = box.querySelector<HTMLElement>(`[data-bstart="${w.id}"]`);
      if (!a || !b) continue;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const x1 = ra.right - r.left, y1 = ra.top + STOP - 6 - r.top;
      const x2 = rb.left + rb.width / 2 - r.left, y2 = rb.top - r.top;
      next.push({ id: w.id, d: `M${x1} ${y1} H${x2 - 16} Q${x2} ${y1} ${x2} ${y1 + 16} V${y2}` });
    }
    if (next.length !== forks.length || next.some((p, i) => p.d !== forks[i].d || p.id !== forks[i].id)) setForks(next);
  });

  useEffect(() => setConfirmAdopt(false), [sel]);

  /* ---------- Editing ---------- */

  const setLines = (u: (l: Plotline[]) => Plotline[]) => onTimeline((tl) => ({ ...tl, plotlines: u(tl.plotlines) }));
  const setWhatIf = (id: string, u: (w: WhatIf) => WhatIf) =>
    onTimeline((tl) => ({ ...tl, whatIfs: tl.whatIfs.map((w) => (w.id === id ? u(w) : w)) }));

  const addLine = () => {
    const id = uid("pt");
    const used = new Set(lines.map((l) => l.color));
    const color = plotColors.find((c) => !used.has(c)) ?? plotColors[lines.length % plotColors.length];
    setLines((l) => [...l, { id, name: t("timeline.newLine"), color }]);
    setRenaming(id);
  };
  const removeLine = (id: string) => {
    setLines((l) => l.filter((x) => x.id !== id));
    if (focus === id) setFocus(null);
    scenes.forEach((s) => s.node.plotlines?.includes(id) && onScene(s.node.id, { plotlines: s.node.plotlines.filter((x) => x !== id) }));
  };
  const toggleLine = (node: BinderNode, id: string) => {
    const now = linesOf(node);
    onScene(node.id, { plotlines: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] });
  };
  const newWhatIf = (from: string) => {
    const id = uid("wi");
    onTimeline((tl) => ({
      ...tl,
      whatIfs: [...tl.whatIfs, { id, question: "", from, cards: [{ id: uid("wc"), title: t("timeline.newCard"), synopsis: "" }] }],
    }));
    setSel({ type: "whatIf", id });
  };
  const addCard = (w: WhatIf) => {
    const id = uid("wc");
    setWhatIf(w.id, (x) => ({ ...x, cards: [...x.cards, { id, title: t("timeline.newCard"), synopsis: "" }] }));
    setSel({ type: "card", whatIf: w.id, id });
  };

  /* ---------- Rendering ---------- */

  const selected = sel?.type === "scene" ? scenes.find((s) => s.node.id === sel.id) : undefined;
  const selWhatIf = sel && sel.type !== "scene" ? timeline.whatIfs.find((w) => w.id === (sel.type === "card" ? sel.whatIf : sel.id)) : undefined;
  const selCard = sel?.type === "card" ? selWhatIf?.cards.find((c) => c.id === sel.id) : undefined;

  const columns = `4.5rem ${SPINE}px minmax(16rem, 30rem)${branches.map(() => ` 2.5rem minmax(13rem, 18rem)`).join("")}`;
  const fade = `transition-opacity duration-300 ${moving ? "opacity-0" : ""}`;

  // A piece of a vertical line: above the dot, below it, or the whole row.
  const seg = (part: "up" | "down" | "all", dashed: boolean) => (
    <span
      aria-hidden="true"
      className={`absolute left-1/2 -translate-x-1/2 ${dashed ? "border-l-2 border-dashed border-graphite/45" : "w-0.5 bg-ink/20"}`}
      style={part === "up" ? { top: 0, height: STOP } : part === "down" ? { top: STOP, bottom: 0 } : { top: 0, bottom: 0 }}
    />
  );

  const branchCells = (i: number, group: boolean) =>
    branches.map((w, bi) => {
      const col = 4 + bi * 2;
      const f = indexOf.get(w.from)!;
      const end = lastCard.get(w.id)!;
      const cell = group ? undefined : cellAt[i]?.get(w.id);
      const through = group ? i > f + 1 && i <= end : false;
      const keyBase = `${w.id}:${group ? "g" : "r"}`;
      const line = (
        <div key={`${keyBase}:l`} className={`relative ${fade}`} style={{ gridColumn: col }}>
          {through && seg("all", true)}
          {cell?.kind === "card" && (
            <>
              {i > f + 1 && seg("up", true)}
              {i < end && seg("down", true)}
              <span
                aria-hidden="true"
                {...(i === f + 1 ? { "data-bstart": w.id } : {})}
                className="absolute left-1/2 size-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-graphite/60 bg-desk"
                style={{ top: STOP }}
              />
            </>
          )}
        </div>
      );
      let body: React.ReactNode = null;
      if (cell?.kind === "question") {
        const isSel = sel?.type === "whatIf" && sel.id === w.id;
        body = (
          <button
            type="button"
            data-flip={`${w.id}:q`}
            onClick={() => setSel(isSel ? null : { type: "whatIf", id: w.id })}
            className={`mt-1.5 -ml-2 flex items-start gap-1.5 rounded-md px-2 py-1 text-left font-book text-[14.5px] leading-snug italic hover:bg-desk-deep ${
              isSel ? "text-pencil-blue" : ""
            } ${w.archived ? "opacity-50" : ""}`}
          >
            <GitBranch className="mt-1 size-3.5 shrink-0 not-italic" aria-hidden="true" />
            {w.question || t("timeline.whatIfNew")}
          </button>
        );
      } else if (cell?.kind === "add") {
        body = (
          <button
            type="button"
            data-flip={`${w.id}:add`}
            onClick={() => addCard(w)}
            className="mt-1 -ml-2 flex items-center gap-1 rounded-md px-2 py-1 text-[12.5px] text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            {t("timeline.addCard")}
          </button>
        );
      } else if (cell?.kind === "card") {
        const c = cell.card;
        const cSel = sel?.type === "card" && sel.id === c.id;
        body = (
          <button
            type="button"
            data-flip={`${w.id}:${c.id}`}
            onClick={() => setSel(cSel ? null : { type: "card", whatIf: w.id, id: c.id })}
            className={`my-1.5 flex w-full flex-col rounded-lg border border-dashed border-graphite/50 px-3 py-2.5 text-left hover:bg-paper ${
              cSel ? "bg-paper ring-2 ring-pencil-blue" : ""
            } ${w.archived ? "opacity-50" : ""}`}
          >
            <span className="text-[14px] leading-snug font-medium">{c.title}</span>
            {c.synopsis && <span className="mt-1 line-clamp-2 font-book text-[13px] leading-snug text-ink/80">{c.synopsis}</span>}
          </button>
        );
      }
      return (
        <Fragment key={keyBase}>
          {line}
          <div style={{ gridColumn: col + 1 }}>{body}</div>
        </Fragment>
      );
    });

  return (
    <div className="relative flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-6 py-2.5">
          <h1 className="text-[15px] font-semibold">{t("timeline.title")}</h1>
          <div role="radiogroup" aria-label={t("timeline.order")} className="flex rounded-lg bg-desk-deep p-0.5">
            {(["story", "chrono"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => switchMode(m)}
                className={`rounded-md px-2.5 py-1 text-[13px] ${
                  mode === m ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"
                }`}
              >
                {t(`timeline.${m}`)}
              </button>
            ))}
          </div>
          {/* Plotlines: click to pick out their scenes; the dot changes colour; double-click renames. */}
          <ul aria-label={t("timeline.lines")} className="flex flex-1 flex-wrap items-center gap-1">
            {lines.map((l) => (
              <li
                key={l.id}
                className={`group flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2 ${focused === l.id ? "bg-paper shadow-[inset_0_0_0_1px_var(--color-rule)]" : ""}`}
              >
                <button
                  type="button"
                  title={t("timeline.color")}
                  aria-label={t("timeline.color")}
                  onClick={() =>
                    setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, color: plotColors[(plotColors.indexOf(x.color) + 1) % plotColors.length] } : x)))
                  }
                  className="size-2.5 rounded-full"
                  style={{ background: plotHex[l.color] }}
                />
                {renaming === l.id ? (
                  <input
                    autoFocus
                    defaultValue={l.name}
                    aria-label={t("timeline.rename")}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => {
                      const name = e.currentTarget.value.trim();
                      if (name) setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, name } : x)));
                      setRenaming(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setRenaming(null);
                    }}
                    className="w-40 rounded border border-rule bg-paper px-1 text-[13px]"
                  />
                ) : (
                  <button
                    type="button"
                    aria-pressed={focused === l.id}
                    title={t("timeline.focusHint")}
                    onClick={() => setFocus(focused === l.id ? null : l.id)}
                    onDoubleClick={() => setRenaming(l.id)}
                    className={`text-[13px] ${focused && focused !== l.id ? "text-graphite" : ""}`}
                  >
                    {l.name}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t("timeline.removeLine", { name: l.name })}
                  onClick={() => removeLine(l.id)}
                  className="rounded-full p-0.5 text-graphite opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-pencil-red"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={addLine}
                aria-label={t("timeline.addLine")}
                title={t("timeline.addLine")}
                className="grid size-6 place-items-center rounded-full text-graphite hover:bg-desk-deep hover:text-ink"
              >
                <Plus className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          </ul>
          {archivedCount > 0 && (
            <button
              type="button"
              aria-pressed={showArchived}
              onClick={() => setShowArchived((v) => !v)}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] ${showArchived ? "bg-desk-deep" : "text-graphite hover:text-ink"}`}
            >
              <Archive className="size-3.5" aria-hidden="true" />
              {t("timeline.archived", { count: archivedCount })}
            </button>
          )}
        </header>

        {scenes.length === 0 ? (
          <p className="p-6 text-graphite">{t("timeline.empty")}</p>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div ref={wrap} className="relative mx-auto grid w-fit px-6 pt-4 pb-6" style={{ gridTemplateColumns: columns }}>
              {Array.from({ length: rowCount }, (_, i) => {
                const s = ordered[i];
                const group = s && groupOf(s);
                const newGroup = !!s && (i === 0 || groupOf(ordered[i - 1]) !== group);
                const isSel = !!s && sel?.type === "scene" && sel.id === s.node.id;
                const own = s ? linesOf(s.node).map((id) => lines.find((l) => l.id === id)!) : [];
                const dim = !!s && !!focused && !own.some((l) => l.id === focused);
                return (
                  <Fragment key={s?.node.id ?? `extra-${i}`}>
                    {newGroup && (
                      <>
                        <div className={`relative ${fade}`} style={{ gridColumn: 2 }}>
                          {i > 0 && seg("all", false)}
                        </div>
                        <h2 className={`pt-6 pb-2 text-[12.5px] font-semibold text-graphite ${fade}`} style={{ gridColumn: 3 }}>
                          {group || "—"}
                        </h2>
                        {branchCells(i, true)}
                      </>
                    )}
                    {s ? (
                      <>
                        <div data-flip={`t:${s.node.id}`} className="pt-3.5 pr-1 text-right text-[12px] leading-tight text-graphite tabular-nums" style={{ gridColumn: 1 }}>
                          {s.node.when ? (
                            <>
                              {mode === "story" && <span className="block text-ink/80">{shortFmt.format(parseWhen(s.node.when)!)}</span>}
                              {hasTime(s.node.when) && <span className="block">{timeFmt.format(parseWhen(s.node.when)!)}</span>}
                            </>
                          ) : (
                            <span className="italic">{t("timeline.undated")}</span>
                          )}
                        </div>
                        <div className={`relative ${fade}`} style={{ gridColumn: 2 }}>
                          {i > 0 && seg("up", false)}
                          {i < last && seg("down", false)}
                          <span
                            aria-hidden="true"
                            className={`absolute left-1/2 size-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-desk ${isSel ? "border-pencil-blue bg-pencil-blue" : "border-ink/55"}`}
                            style={{ top: STOP }}
                          />
                        </div>
                        <div style={{ gridColumn: 3 }} className={`py-1.5 transition-opacity duration-300 ${dim ? "opacity-30" : ""}`}>
                          <button
                            type="button"
                            data-flip={s.node.id}
                            data-scene={s.node.id}
                            onClick={() => setSel(isSel ? null : { type: "scene", id: s.node.id })}
                            onDoubleClick={() => onOpen(s.node.id)}
                            className={`relative flex w-full flex-col overflow-hidden rounded-lg border border-rule bg-paper py-2.5 pr-3 pl-4 text-left shadow-[0_1px_2px_rgb(0_0_0/0.06)] transition-shadow hover:shadow-[0_4px_14px_-6px_rgb(0_0_0/0.22)] ${
                              isSel ? "ring-2 ring-pencil-blue" : ""
                            }`}
                          >
                            {/* The plotlines' colours along the left edge */}
                            {own.length > 0 && (
                              <span aria-hidden="true" className="absolute inset-y-0 left-0 flex w-1 flex-col">
                                {own.map((l) => (
                                  <span key={l.id} className="flex-1" style={{ background: plotHex[l.color] }} />
                                ))}
                              </span>
                            )}
                            <span className="flex items-baseline gap-2">
                              <span className="text-[11.5px] text-graphite tabular-nums">{s.n}</span>
                              <span className="flex-1 text-[14px] leading-snug font-medium">{s.node.title}</span>
                              {s.node.status && (
                                <span aria-hidden="true" className={`size-2 shrink-0 self-center rounded-full ${statusDot[s.node.status]}`} />
                              )}
                            </span>
                            {s.node.synopsis && (
                              <span className="mt-1 line-clamp-2 font-book text-[13px] leading-snug text-ink/85">{s.node.synopsis}</span>
                            )}
                            {own.length > 0 && (
                              <span className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-graphite">
                                {own.map((l) => (
                                  <span key={l.id} className="flex items-center gap-1">
                                    <span className="size-1.5 rounded-full" style={{ background: plotHex[l.color] }} />
                                    {l.name}
                                  </span>
                                ))}
                              </span>
                            )}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div style={{ gridColumn: "1 / span 3" }} />
                    )}
                    {branchCells(i, false)}
                  </Fragment>
                );
              })}
              <svg aria-hidden="true" className={`pointer-events-none absolute inset-0 size-full overflow-visible ${fade}`}>
                {forks.map((p) => (
                  <path key={p.id} d={p.d} fill="none" stroke="var(--color-graphite)" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
                ))}
              </svg>
              <p className="pt-6 text-[12px] text-graphite" style={{ gridColumn: "3 / -1" }}>
                {t("timeline.intro")}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Inspector */}
      {sel && (selected || selWhatIf) && (
        <aside aria-label={t("timeline.details")} className="w-80 shrink-0 overflow-y-auto border-l border-rule bg-chrome p-4">
          <div className="mb-3 flex justify-end">
            <button type="button" onClick={() => setSel(null)} aria-label={t("timeline.close")} className="rounded p-1 text-graphite hover:text-ink">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {selected && (
            <div className="space-y-4">
              <div>
                <p className="text-[12px] text-graphite">{selected.chapter}</p>
                <h2 className="text-[17px] leading-snug font-semibold">{selected.node.title}</h2>
                {selected.node.synopsis && <p className="mt-1.5 font-book text-[14px] leading-snug text-ink/85">{selected.node.synopsis}</p>}
              </div>
              <fieldset>
                <legend className="mb-1.5 text-[12.5px] font-medium">{t("timeline.when")}</legend>
                <div className="flex gap-2">
                  <input
                    type="date"
                    aria-label={t("timeline.day")}
                    value={selected.node.when?.slice(0, 10) ?? ""}
                    onChange={(e) => {
                      const day = e.currentTarget.value;
                      const time = selected.node.when?.split("T")[1];
                      onScene(selected.node.id, { when: day ? (time ? `${day}T${time}` : day) : undefined });
                    }}
                    className="min-w-0 flex-1 rounded-md border border-rule bg-paper px-2 py-1 text-[13px]"
                  />
                  <input
                    type="time"
                    aria-label={t("timeline.time")}
                    disabled={!selected.node.when}
                    value={selected.node.when?.split("T")[1] ?? ""}
                    onChange={(e) => {
                      const day = selected.node.when?.slice(0, 10);
                      if (!day) return;
                      const time = e.currentTarget.value;
                      onScene(selected.node.id, { when: time ? `${day}T${time}` : day });
                    }}
                    className="w-[6.5rem] rounded-md border border-rule bg-paper px-2 py-1 text-[13px] disabled:opacity-40"
                  />
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1.5 text-[12.5px] font-medium">{t("timeline.lines")}</legend>
                {lines.length === 0 && <p className="text-[12.5px] text-graphite">{t("timeline.noLines")}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {lines.map((l) => {
                    const on = linesOf(selected.node).includes(l.id);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleLine(selected.node, l.id)}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] ${on ? "border-ink/60 bg-paper" : "border-rule text-graphite"}`}
                      >
                        <span className="size-2 rounded-full" style={{ background: plotHex[l.color], opacity: on ? 1 : 0.4 }} />
                        {l.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={() => onOpen(selected.node.id)} className="rounded-md bg-ink px-3 py-1.5 text-[13px] text-paper">
                  {t("timeline.open")}
                </button>
                <button
                  type="button"
                  onClick={() => newWhatIf(selected.node.id)}
                  className="flex items-center gap-1.5 rounded-md border border-rule px-3 py-1.5 text-[13px] hover:bg-desk-deep"
                >
                  <GitBranch className="size-3.5" aria-hidden="true" />
                  {t("timeline.whatIf")}
                </button>
              </div>
              <p className="text-[12px] text-graphite">{t("timeline.whatIfHint")}</p>
            </div>
          )}

          {selWhatIf && !selCard && (
            <WhatIfPanel
              w={selWhatIf}
              fromTitle={scenes.find((s) => s.node.id === selWhatIf.from)?.node.title ?? ""}
              confirm={confirmAdopt}
              onConfirm={setConfirmAdopt}
              onChange={(u) => setWhatIf(selWhatIf.id, u)}
              onAddCard={() => addCard(selWhatIf)}
              onAdopt={() => {
                onAdopt(selWhatIf);
                setWhatIf(selWhatIf.id, (x) => ({ ...x, adopted: true, archived: true }));
                setSel(null);
              }}
              onRemove={() => {
                onTimeline((tl) => ({ ...tl, whatIfs: tl.whatIfs.filter((x) => x.id !== selWhatIf.id) }));
                setSel(null);
              }}
            />
          )}

          {selWhatIf && selCard && (
            <CardPanel
              card={selCard}
              question={selWhatIf.question}
              onBack={() => setSel({ type: "whatIf", id: selWhatIf.id })}
              onChange={(patch) =>
                setWhatIf(selWhatIf.id, (x) => ({ ...x, cards: x.cards.map((c) => (c.id === selCard.id ? { ...c, ...patch } : c)) }))
              }
              onRemove={() => {
                setWhatIf(selWhatIf.id, (x) => ({ ...x, cards: x.cards.filter((c) => c.id !== selCard.id) }));
                setSel({ type: "whatIf", id: selWhatIf.id });
              }}
            />
          )}
        </aside>
      )}
    </div>
  );
}

function WhatIfPanel({
  w,
  fromTitle,
  confirm,
  onConfirm,
  onChange,
  onAddCard,
  onAdopt,
  onRemove,
}: {
  w: WhatIf;
  fromTitle: string;
  confirm: boolean;
  onConfirm: (v: boolean) => void;
  onChange: (u: (w: WhatIf) => WhatIf) => void;
  onAddCard: () => void;
  onAdopt: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <p className="flex items-center gap-1.5 text-[12px] text-graphite">
          <GitBranch className="size-3.5" aria-hidden="true" />
          {t("timeline.from", { scene: fromTitle })}
        </p>
        <label className="mt-2 block">
          <span className="sr-only">{t("timeline.question")}</span>
          <textarea
            rows={3}
            autoFocus={!w.question}
            placeholder={t("timeline.whatIfNew")}
            value={w.question}
            onChange={(e) => {
              const question = e.currentTarget.value;
              onChange((x) => ({ ...x, question }));
            }}
            className="w-full resize-none rounded-md border border-rule bg-paper px-2.5 py-2 text-[15px] leading-snug italic"
          />
        </label>
      </div>
      <p className="text-[12.5px] text-graphite">{t("timeline.whatIfHint")}</p>
      {w.adopted && <p className="flex items-center gap-1.5 text-[13px] font-medium"><Check className="size-4" aria-hidden="true" />{t("timeline.adopted")}</p>}
      {!w.archived && (
        <div className="space-y-2">
          <button type="button" onClick={onAddCard} className="flex items-center gap-1.5 rounded-md border border-rule px-3 py-1.5 text-[13px] hover:bg-desk-deep">
            <Plus className="size-3.5" aria-hidden="true" />
            {t("timeline.addCard")}
          </button>
          {confirm ? (
            <div className="rounded-md border border-rule bg-paper p-3 text-[13px]">
              <p>{t("timeline.adoptConfirm", { count: w.cards.length, scene: fromTitle })}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={onAdopt} disabled={!w.cards.length} className="rounded-md bg-ink px-3 py-1.5 text-paper disabled:opacity-40">
                  {t("timeline.adopt")}
                </button>
                <button type="button" onClick={() => onConfirm(false)} className="rounded-md px-3 py-1.5 text-graphite hover:text-ink">
                  {t("timeline.cancel")}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={!w.cards.length}
              onClick={() => onConfirm(true)}
              className="block rounded-md bg-ink px-3 py-1.5 text-[13px] text-paper disabled:opacity-40"
            >
              {t("timeline.adopt")}
            </button>
          )}
        </div>
      )}
      <div className="flex gap-2 border-t border-rule pt-3">
        <button
          type="button"
          onClick={() => onChange((x) => ({ ...x, archived: !x.archived }))}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-graphite hover:text-ink"
        >
          {w.archived ? <ArchiveRestore className="size-3.5" aria-hidden="true" /> : <Archive className="size-3.5" aria-hidden="true" />}
          {w.archived ? t("timeline.restore") : t("timeline.archive")}
        </button>
        <button type="button" onClick={onRemove} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-graphite hover:text-pencil-red">
          <Trash2 className="size-3.5" aria-hidden="true" />
          {t("timeline.remove")}
        </button>
      </div>
    </div>
  );
}

function CardPanel({
  card,
  question,
  onBack,
  onChange,
  onRemove,
}: {
  card: WhatIfCard;
  question: string;
  onBack: () => void;
  onChange: (patch: Partial<WhatIfCard>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="flex items-start gap-1.5 text-left text-[12.5px] text-graphite italic hover:text-ink">
        <GitBranch className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {question}
      </button>
      <label className="block">
        <span className="mb-1 block text-[12.5px] font-medium">{t("timeline.cardTitle")}</span>
        <input
          value={card.title}
          onChange={(e) => onChange({ title: e.currentTarget.value })}
          className="w-full rounded-md border border-rule bg-paper px-2.5 py-1.5 text-[14px]"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[12.5px] font-medium">{t("timeline.cardSynopsis")}</span>
        <textarea
          rows={5}
          value={card.synopsis}
          onChange={(e) => onChange({ synopsis: e.currentTarget.value })}
          className="w-full resize-none rounded-md border border-rule bg-paper px-2.5 py-2 font-book text-[14px] leading-snug"
        />
      </label>
      <button type="button" onClick={onRemove} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-graphite hover:text-pencil-red">
        <Trash2 className="size-3.5" aria-hidden="true" />
        {t("timeline.removeCard")}
      </button>
    </div>
  );
}
