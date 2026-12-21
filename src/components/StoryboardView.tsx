import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowRight,
  Eraser,
  ImagePlus,
  LoaderCircle,
  MessageSquareQuote,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
  Undo2,
  WandSparkles,
} from "lucide-react";
import { moves, newShot, shotSizes, strokePath, type Shot, type Stroke } from "../storyboard/types";
import { Menu } from "./Menu";
import { proposeShots } from "../ai/shots";

interface Props {
  heading: string;
  /** The scene's screenplay HTML: its lines can be linked to a shot. */
  sceneHtml: string;
  shots: Shot[];
  onChange: (shots: Shot[]) => void;
  /** Where the shot proposals come from: the local model assigned to storyboards, if any. */
  ai: { ollamaUrl: string; model?: string };
  /** For the AI log: shots kept or discarded, and the model that proposed them. */
  onAiOutcome?: (count: number, outcome: "kept" | "discarded", by: string) => void;
}

type Proposals =
  | { state: "busy" }
  | { state: "error"; error: string }
  | { state: "ready"; shots: Shot[]; by: string };

/** Lines of the scene a shot can carry: action as it is, dialogue with its character. */
function sceneLines(html: string): string[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const out: string[] = [];
  let who = "";
  let aside = "";
  for (const p of doc.body.children) {
    const el = (p as HTMLElement).dataset.sp;
    const text = (p.textContent ?? "").trim();
    if (!text) continue;
    if (el === "character") who = text.toUpperCase();
    else if (el === "parenthetical") aside = text;
    else if (el === "dialogue") {
      out.push(`${who}${aside ? ` (${aside})` : ""}: «${text}»`);
      aside = "";
    } else if (el === "action") out.push(text);
  }
  return out;
}

const fmtSeconds = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function StoryboardView({ heading, sceneHtml, shots, onChange, ai, onAiOutcome }: Props) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"grid" | "animatic">("grid");
  const [proposals, setProposals] = useState<Proposals | null>(null);
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);
  const lines = useMemo(() => sceneLines(sceneHtml), [sceneHtml]);
  const total = shots.reduce((n, s) => n + s.seconds, 0);

  const update = (id: string, patch: Partial<Shot>) => onChange(shots.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const propose = async () => {
    asking.current?.abort();
    const ctrl = (asking.current = new AbortController());
    setMode("grid");
    setProposals({ state: "busy" });
    try {
      const { shots: list, by } = await proposeShots({ heading, lines }, { ollamaUrl: ai.ollamaUrl, model: ai.model, signal: ctrl.signal });
      if (!ctrl.signal.aborted) setProposals(list.length ? { state: "ready", shots: list, by } : null);
    } catch (e) {
      if (!ctrl.signal.aborted) setProposals({ state: "error", error: e instanceof Error ? e.message : String(e) });
    }
  };
  // Kept proposals join the storyboard; the rest stay in the tray until discarded.
  const keep = (list: Shot[]) => {
    if (proposals?.state !== "ready") return;
    onChange([...shots, ...list]);
    if (proposals.by !== "sample") onAiOutcome?.(list.length, "kept", proposals.by);
    const left = proposals.shots.filter((p) => !list.includes(p));
    setProposals(left.length ? { ...proposals, shots: left } : null);
  };
  const discard = (p: Shot) => {
    if (proposals?.state !== "ready") return;
    if (proposals.by !== "sample") onAiOutcome?.(1, "discarded", proposals.by);
    const left = proposals.shots.filter((x) => x !== p);
    setProposals(left.length ? { ...proposals, shots: left } : null);
  };

  const move = (i: number, by: number) => {
    const next = [...shots];
    const [s] = next.splice(i, 1);
    next.splice(i + by, 0, s);
    onChange(next);
  };

  return (
    <div className="mx-auto max-w-[72rem]">
      <header className="mb-6 flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="mr-auto">
          <h1 className="font-['Courier_Prime',monospace] text-[19px] font-bold uppercase">{heading}</h1>
          <p className="mt-0.5 text-[13px] text-graphite tabular-nums">
            {t("storyboard.summary", { count: shots.length, time: fmtSeconds(total) })}
          </p>
        </div>
        <div role="radiogroup" aria-label={t("storyboard.mode")} className="flex rounded-lg bg-desk-deep p-0.5">
          {(["grid", "animatic"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              disabled={m === "animatic" && !shots.length}
              onClick={() => setMode(m)}
              className={`rounded-md px-2.5 py-1 text-[13px] disabled:opacity-40 ${
                mode === m ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"
              }`}
            >
              {t(`storyboard.modes.${m}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={propose}
          disabled={proposals?.state === "busy"}
          className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep disabled:opacity-60"
        >
          {proposals?.state === "busy" ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <WandSparkles size={14} aria-hidden />}
          {proposals?.state === "busy" ? t("storyboard.ai.proposing") : t("storyboard.ai.propose")}
        </button>
        <button
          type="button"
          onClick={() => onChange([...shots, newShot()])}
          className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13px] font-medium text-paper"
        >
          <Plus size={14} aria-hidden />
          {t("storyboard.add")}
        </button>
      </header>

      {proposals && proposals.state !== "busy" && (
        <ProposalTray
          proposals={proposals}
          onKeep={keep}
          onDiscard={discard}
          onDiscardAll={() => {
            if (proposals.state === "ready" && proposals.by !== "sample") onAiOutcome?.(proposals.shots.length, "discarded", proposals.by);
            setProposals(null);
          }}
          onRetry={propose}
        />
      )}

      {mode === "animatic" && shots.length > 0 ? (
        <Animatic shots={shots} />
      ) : shots.length === 0 ? (
        <div className="rounded-lg border border-dashed border-rule px-8 py-14 text-center">
          <p className="text-[15px]">{t("storyboard.emptyTitle")}</p>
          <p className="mt-1 text-[13.5px] text-graphite">{t("storyboard.emptyText")}</p>
        </div>
      ) : (
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-x-5 gap-y-7">
          {shots.map((s, i) => (
            <ShotCard
              key={s.id}
              shot={s}
              n={i + 1}
              lines={lines}
              first={i === 0}
              last={i === shots.length - 1}
              onChange={(patch) => update(s.id, patch)}
              onMove={(by) => move(i, by)}
              onRemove={() => onChange(shots.filter((x) => x.id !== s.id))}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

/* ---------- The AI's proposals: shown apart from the storyboard, each kept or discarded by the writer ---------- */

function ProposalTray({
  proposals,
  onKeep,
  onDiscard,
  onDiscardAll,
  onRetry,
}: {
  proposals: Exclude<Proposals, { state: "busy" }>;
  onKeep: (list: Shot[]) => void;
  onDiscard: (p: Shot) => void;
  onDiscardAll: () => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const btn = "rounded-md px-2.5 py-1 text-[13px] hover:bg-desk-deep";
  if (proposals.state === "error")
    return (
      <div className="mb-7 flex items-center gap-3 rounded-lg bg-desk-deep px-4 py-3 text-[13.5px]">
        <p className="mr-auto text-pencil-red">{t("storyboard.ai.error", { error: proposals.error })}</p>
        <button type="button" onClick={onRetry} className={btn}>{t("storyboard.ai.retry")}</button>
        <button type="button" onClick={onDiscardAll} className={btn}>{t("storyboard.ai.discard")}</button>
      </div>
    );
  const { shots, by } = proposals;
  return (
    <section aria-label={t("storyboard.ai.title", { count: shots.length })} className="arrive mb-9 rounded-xl bg-desk-deep/70 p-4 shadow-[inset_0_0_0_1px_var(--color-rule)]">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-[14px] font-semibold">{t("storyboard.ai.title", { count: shots.length })}</h2>
        <p className="mr-auto max-w-[44rem] text-[12.5px] text-graphite">
          {by === "sample" ? t("storyboard.ai.sample") : t("storyboard.ai.from", { model: by })}
        </p>
        <button type="button" onClick={() => onKeep(shots)} className="rounded-md bg-ink px-2.5 py-1 text-[13px] font-medium text-paper">
          {t("storyboard.ai.keepAll")}
        </button>
        <button type="button" onClick={onDiscardAll} className={btn}>{t("storyboard.ai.discardAll")}</button>
      </div>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4">
        {shots.map((p) => (
          <li key={p.id} className="flex flex-col">
            <Frame shot={p} />
            <p className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
              <span className="rounded bg-paper px-1.5 py-0.5">{t(`storyboard.sizes.${p.size}`)}</span>
              <span className="rounded bg-paper px-1.5 py-0.5">{t(`storyboard.moves.${p.move}`)}</span>
              <span className="rounded bg-paper px-1.5 py-0.5 tabular-nums">{t("storyboard.seconds", { count: p.seconds })}</span>
            </p>
            <p className={`mt-1.5 line-clamp-3 text-[12.5px] ${p.text ? "" : "text-graphite italic"}`}>{p.text || t("storyboard.ai.noLine")}</p>
            <div className="mt-auto flex gap-1 pt-2">
              <button type="button" onClick={() => onKeep([p])} className="rounded-md bg-paper px-2.5 py-1 text-[13px] font-medium shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk">
                {t("storyboard.ai.keep")}
              </button>
              <button type="button" onClick={() => onDiscard(p)} className={btn}>{t("storyboard.ai.discard")}</button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- One shot: the frame, how it's framed, and what happens in it ---------- */

function ShotCard({
  shot,
  n,
  lines,
  first,
  last,
  onChange,
  onMove,
  onRemove,
}: {
  shot: Shot;
  n: number;
  lines: string[];
  first: boolean;
  last: boolean;
  onChange: (patch: Partial<Shot>) => void;
  onMove: (by: number) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  const icon = "rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink disabled:opacity-30";
  const chip =
    "inline-flex items-center rounded-md bg-desk-deep px-2 py-0.5 text-[12.5px] hover:bg-rule aria-expanded:bg-rule";
  const menuItem = (on: boolean) =>
    `flex w-full items-center rounded-md px-2 py-1 text-left text-[13px] hover:bg-desk-deep focus-visible:bg-desk-deep ${on ? "font-semibold" : ""}`;

  return (
    <li className="group flex flex-col">
      <div className="mb-1.5 flex items-center gap-1">
        <span className="font-['Courier_Prime',monospace] text-[13px] font-bold tabular-nums">
          {t("storyboard.shot", { n })}
        </span>
        <span className="mr-auto pl-1.5">
          {shot.by && (
            <span title={shot.by === "sample" ? undefined : t("storyboard.ai.badgeTitle", { by: shot.by.replace(/^ollama:/, "") })} className="rounded bg-desk-deep px-1.5 py-0.5 text-[11px] text-graphite">
              {t(shot.by === "sample" ? "storyboard.ai.rulesBadge" : "storyboard.ai.badge")}
            </span>
          )}
        </span>
        <button type="button" disabled={first} onClick={() => onMove(-1)} aria-label={t("storyboard.earlier")} title={t("storyboard.earlier")} className={icon}>
          <ArrowLeft size={14} />
        </button>
        <button type="button" disabled={last} onClick={() => onMove(1)} aria-label={t("storyboard.later")} title={t("storyboard.later")} className={icon}>
          <ArrowRight size={14} />
        </button>
        <button type="button" onClick={onRemove} aria-label={t("storyboard.remove", { n })} title={t("storyboard.remove", { n })} className={`${icon} hover:text-pencil-red`}>
          <Trash2 size={14} />
        </button>
      </div>

      <Frame shot={shot} onStrokes={(strokes) => onChange({ strokes })} />

      <div className="mt-1.5 flex items-center gap-0.5">
        <button
          type="button"
          disabled={!shot.strokes.length}
          onClick={() => onChange({ strokes: shot.strokes.slice(0, -1) })}
          aria-label={t("storyboard.undo")}
          title={t("storyboard.undo")}
          className={icon}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          disabled={!shot.strokes.length && !shot.photo}
          onClick={() => onChange({ strokes: [], photo: undefined })}
          aria-label={t("storyboard.clear")}
          title={t("storyboard.clear")}
          className={icon}
        >
          <Eraser size={14} />
        </button>
        <button type="button" onClick={() => file.current?.click()} aria-label={t("storyboard.photo")} title={t("storyboard.photo")} className={icon}>
          <ImagePlus size={14} />
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const r = new FileReader();
            r.onload = () => onChange({ photo: String(r.result) });
            r.readAsDataURL(f);
          }}
        />
        <span className="ml-auto text-[11.5px] text-graphite opacity-0 transition-opacity group-hover:opacity-100">
          {t("storyboard.drawHint")}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Menu label={t("storyboard.size")} align="left" triggerClassName={chip} trigger={<span>{t(`storyboard.sizes.${shot.size}`)}</span>}>
          {(close) =>
            shotSizes.map((s) => (
              <button
                key={s}
                type="button"
                role="menuitemradio"
                aria-checked={shot.size === s}
                onClick={() => {
                  onChange({ size: s });
                  close();
                }}
                className={menuItem(shot.size === s)}
              >
                {t(`storyboard.sizes.${s}`)}
              </button>
            ))
          }
        </Menu>
        <Menu label={t("storyboard.move")} align="left" triggerClassName={chip} trigger={<span>{t(`storyboard.moves.${shot.move}`)}</span>}>
          {(close) =>
            moves.map((m) => (
              <button
                key={m}
                type="button"
                role="menuitemradio"
                aria-checked={shot.move === m}
                onClick={() => {
                  onChange({ move: m });
                  close();
                }}
                className={menuItem(shot.move === m)}
              >
                {t(`storyboard.moves.${m}`)}
              </button>
            ))
          }
        </Menu>
        <span className="ml-auto inline-flex items-center rounded-md bg-desk-deep text-[12.5px] tabular-nums">
          <button
            type="button"
            onClick={() => onChange({ seconds: Math.max(1, shot.seconds - 1) })}
            aria-label={t("storyboard.shorter")}
            className="rounded-l-md px-1.5 py-0.5 hover:bg-rule"
          >
            −
          </button>
          <span className="w-9 text-center" aria-label={t("storyboard.seconds", { count: shot.seconds })}>
            {shot.seconds}″
          </span>
          <button
            type="button"
            onClick={() => onChange({ seconds: Math.min(60, shot.seconds + 1) })}
            aria-label={t("storyboard.longer")}
            className="rounded-r-md px-1.5 py-0.5 hover:bg-rule"
          >
            +
          </button>
        </span>
      </div>

      <div className="relative mt-2">
        <textarea
          value={shot.text}
          onChange={(e) => onChange({ text: e.target.value })}
          rows={2}
          placeholder={t("storyboard.textPlaceholder")}
          aria-label={t("storyboard.text", { n })}
          className="w-full resize-none rounded-md border border-transparent bg-transparent px-1.5 py-1 pr-7 text-[13.5px] leading-snug hover:border-rule focus:border-pencil-blue focus:outline-none"
        />
        {lines.length > 0 && (
          <div className="absolute top-0.5 right-0.5">
            <Menu
              label={t("storyboard.fromScript")}
              triggerClassName="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink aria-expanded:bg-desk-deep"
              trigger={<MessageSquareQuote size={14} aria-label={t("storyboard.fromScript")} />}
            >
              {(close) => (
                <div className="max-h-72 w-80 overflow-y-auto">
                  <p className="px-2 pt-1 pb-1.5 text-[12px] font-semibold text-graphite">{t("storyboard.fromScript")}</p>
                  {lines.map((l, i) => (
                    <button
                      key={i}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onChange({ text: l });
                        close();
                      }}
                      className="block w-full rounded-md px-2 py-1 text-left font-['Courier_Prime',monospace] text-[12.5px] leading-snug hover:bg-desk-deep focus-visible:bg-desk-deep"
                    >
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </Menu>
          </div>
        )}
      </div>
    </li>
  );
}

/* ---------- The 16:9 frame: draw on it with the mouse, a pen or a finger ---------- */

function Frame({ shot, onStrokes, big = false }: { shot: Shot; onStrokes?: (s: Stroke[]) => void; big?: boolean }) {
  const { t } = useTranslation();
  const svg = useRef<SVGSVGElement>(null);
  const [live, setLive] = useState<Stroke | null>(null);

  const point = (e: ReactPointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) / r.width) * 1600) / 10,
      Math.round(((e.clientY - r.top) / r.height) * 900) / 10,
    ];
  };

  return (
    <svg
      ref={svg}
      viewBox="0 0 160 90"
      role="img"
      aria-label={shot.text || t("storyboard.emptyFrame")}
      className={`block aspect-video w-full touch-none rounded-[2px] bg-paper text-ink shadow-[0_0_0_1px_var(--color-rule),0_6px_18px_-10px_rgb(0_0_0/0.35)] ${onStrokes ? "cursor-crosshair" : ""}`}
      onPointerDown={
        onStrokes &&
        ((e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setLive([point(e)]);
        })
      }
      onPointerMove={
        onStrokes &&
        ((e) => {
          if (!live) return;
          const p = point(e);
          const [lx, ly] = live[live.length - 1];
          if (Math.hypot(p[0] - lx, p[1] - ly) > 0.8) setLive([...live, p]);
        })
      }
      onPointerUp={
        onStrokes &&
        (() => {
          if (live) onStrokes([...shot.strokes, live]);
          setLive(null);
        })
      }
    >
      {shot.photo && <image href={shot.photo} width="160" height="90" preserveAspectRatio="xMidYMid slice" opacity={shot.strokes.length ? 0.55 : 1} />}
      <g fill="none" stroke="currentColor" strokeWidth={big ? 0.7 : 0.9} strokeLinecap="round" strokeLinejoin="round">
        {shot.strokes.map((s, i) => (
          <path key={i} d={strokePath(s)} />
        ))}
        {live && <path d={strokePath(live)} />}
      </g>
      {/* Safe-area guides, faint like the printed lines on storyboard paper. */}
      <rect x="8" y="4.5" width="144" height="81" fill="none" stroke="var(--color-rule)" strokeWidth="0.3" strokeDasharray="1.5 1.5" />
    </svg>
  );
}

/* ---------- Animatic: the shots one after another, for their duration ---------- */

function Animatic({ shots }: { shots: Shot[] }) {
  const { t } = useTranslation();
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const index = Math.min(i, shots.length - 1);
  const shot = shots[index];
  const total = shots.reduce((n, s) => n + s.seconds, 0);
  const before = shots.slice(0, index).reduce((n, s) => n + s.seconds, 0);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const start = performance.now() - elapsed * 1000;
    const tick = (now: number) => {
      const e = (now - start) / 1000;
      if (e >= shot.seconds) {
        setElapsed(0);
        if (index < shots.length - 1) setI(index + 1);
        else setPlaying(false);
        return;
      }
      setElapsed(e);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, index]);

  const go = (to: number) => {
    setI(Math.max(0, Math.min(shots.length - 1, to)));
    setElapsed(0);
  };
  const ctl = "rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink disabled:opacity-30";

  return (
    <div
      className="mx-auto max-w-[56rem]"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === " " && e.target === e.currentTarget) {
          e.preventDefault();
          setPlaying((p) => !p);
        }
      }}
    >
      <div className="relative">
        <Frame shot={shot} big />
        <p className="absolute top-2 left-3 font-['Courier_Prime',monospace] text-[12px] font-bold text-graphite">
          {t("storyboard.shot", { n: index + 1 })} · {t(`storyboard.sizes.${shot.size}`)} · {t(`storyboard.moves.${shot.move}`)}
        </p>
      </div>
      <p className="mt-4 min-h-[3em] text-center font-['Courier_Prime',monospace] text-[16px] leading-snug" aria-live="polite">
        {shot.text}
      </p>

      {/* The timeline: each shot is as wide as it lasts. */}
      <div className="mt-4 flex h-2 gap-px overflow-hidden rounded-full" aria-hidden>
        {shots.map((s, k) => (
          <button
            key={s.id}
            type="button"
            tabIndex={-1}
            onClick={() => go(k)}
            style={{ flexGrow: s.seconds }}
            className="relative basis-0 bg-desk-deep"
          >
            <span
              className="absolute inset-y-0 left-0 bg-pencil-blue"
              style={{ width: k < index ? "100%" : k === index ? `${(elapsed / s.seconds) * 100}%` : "0%" }}
            />
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-center gap-2">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label={t("storyboard.previous")} className={ctl}>
          <SkipBack size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!playing && index === shots.length - 1 && elapsed === 0 && shots.length > 1) go(0);
            setPlaying((p) => !p);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3.5 py-1.5 text-[13.5px] font-medium text-paper"
        >
          {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
          {playing ? t("storyboard.pause") : t("storyboard.play")}
        </button>
        <button type="button" onClick={() => go(index + 1)} disabled={index === shots.length - 1} aria-label={t("storyboard.next")} className={ctl}>
          <SkipForward size={16} />
        </button>
        <span className="ml-3 text-[12.5px] text-graphite tabular-nums">
          {fmtSeconds(before + elapsed)} / {fmtSeconds(total)}
        </span>
      </div>
    </div>
  );
}
