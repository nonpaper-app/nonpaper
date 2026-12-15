import { PrintBoard } from "./PrintBoard";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Film, LoaderCircle, Mic, Pause, Play, Plus, Square, TextInitial, X } from "lucide-react";
import { StatusDot, useLists } from "../project/lists";
import type { BinderNode, Postit, PostitColor } from "../data/sample";
import { startRecording } from "../ai/dictation";
import { Segmented } from "./SettingsDialog";
import { embedUrl } from "../media/video";

const postitBg: Record<PostitColor, string> = {
  yellow: "bg-[#f4e9a6]",
  blue: "bg-[#d9e3f4]",
  pink: "bg-[#f3d9d6]",
};
const postitTilt = ["-rotate-1", "rotate-[0.6deg]", "-rotate-[0.4deg]", "rotate-1"];
const colors: PostitColor[] = ["yellow", "blue", "pink"];

export const boardModes = ["cards", "free", "labels", "outline", "text"] as const;
export type BoardMode = (typeof boardModes)[number];

interface Props {
  /** The outline's columns, for printing it. */
  columns?: readonly string[];
  folder: BinderNode;
  wordCounts: Record<string, number>;
  postits: Postit[];
  onOpen: (id: string) => void;
  onReorder: (folderId: string, fromIndex: number, toIndex: number) => void;
  onPostitsChange: (folderId: string, postits: Postit[]) => void;
  /** Turns a voice note into text with the writer's dictation, when it is set up. */
  transcribe?: (audio: Blob) => Promise<string>;
  /** A video file for a note: kept in Materials, its id returned. */
  addVideoFile?: (file: File) => Promise<string | undefined>;
  /** The playable address of a video in Materials. */
  mediaSrc?: (id: string) => string | undefined;
  /** Cards, outline, or the text one scene after the other; `children` is what the last two show. */
  /** Opens the folder's own text; absent where folders have none. */
  onFolderText?: () => void;
  onPatch: (id: string, patch: Partial<BinderNode>) => void;
  mode: BoardMode;
  onMode: (m: BoardMode) => void;
  children?: ReactNode;
}

/**
 * The board: a folder's documents as index cards
 * (red line at the top, blue lines), plus free sticky notes.
 */
export function Board({ folder, columns, wordCounts, postits, onOpen, onReorder, onPostitsChange, transcribe, addVideoFile, mediaSrc, onFolderText, onPatch, mode, onMode, children: other }: Props) {
  const { t } = useTranslation();
  const { status, label: labelOf } = useLists();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const children = folder.children ?? [];

  const wordsOf = (n: BinderNode): number =>
    n.kind === "folder" ? (n.children ?? []).reduce((s, c) => s + wordsOf(c), wordCounts[n.id] ?? 0) : (wordCounts[n.id] ?? 0);

  const update = (id: string, change: Partial<Postit>) =>
    onPostitsChange(folder.id, postits.map((x) => (x.id === id ? { ...x, ...change } : x)));

  const addPostit = () =>
    onPostitsChange(folder.id, [
      ...postits,
      { id: `pi-${Date.now()}`, text: "", color: colors[postits.length % colors.length] },
    ]);

  return (
    <div className={`mx-auto ${mode === "outline" || mode === "free" || mode === "labels" ? "max-w-[90rem]" : "max-w-[68rem]"}`}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-tight font-medium">{folder.title}</h1>
          {folder.synopsis && (
            <p className="mt-1 max-w-[62ch] text-[15px] text-graphite italic">{folder.synopsis}</p>
          )}
          {onFolderText && (
            <button type="button" onClick={onFolderText} className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-graphite underline-offset-2 hover:text-ink hover:underline">
              <TextInitial size={13} aria-hidden />
              {t((wordCounts[folder.id] ?? 0) > 0 ? "board.folderText" : "board.folderTextAdd")}
            </button>
          )}
        </div>
        <div className="flex max-w-full min-w-0 items-center gap-2 overflow-x-auto whitespace-nowrap">
          <Segmented value={mode} onChange={onMode} options={boardModes.map((m) => ({ value: m, label: t(`boardModes.${m}`) }))} />
          {(mode === "cards" || mode === "outline") && <PrintBoard title={folder.title} nodes={children} mode={mode} wordsOf={wordsOf} columns={columns} />}
        </div>
      </header>
      {other}
      {mode === "free" && <FreeBoard nodes={children} wordsOf={wordsOf} onOpen={onOpen} onPatch={onPatch} />}
      {mode === "labels" && <LabelBoard nodes={children} wordsOf={wordsOf} onOpen={onOpen} onPatch={onPatch} />}
      <div hidden={mode !== "cards"}>
      <p className="mb-4 text-[12.5px] text-graphite">{t("board.intro")}</p>

      {children.length === 0 && <p className="text-graphite">{t("board.empty")}</p>}

      <ol className="grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] gap-5">
        {children.map((n, i) => (
          <li
            key={n.id}
            draggable
            onDragStart={(e) => {
              setDragIndex(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverIndex(i);
            }}
            onDragLeave={() => setOverIndex((o) => (o === i ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== i) onReorder(folder.id, dragIndex, i);
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
            }}
            className={`transition-transform ${dragIndex === i ? "opacity-40" : ""} ${
              overIndex === i && dragIndex !== i ? "translate-x-1.5" : ""
            }`}
          >
            <button
              type="button"
              onDoubleClick={() => onOpen(n.id)}
              onKeyDown={(e) => e.key === "Enter" && onOpen(n.id)}
              aria-label={t("board.open", { title: n.title })}
              className={`index-card flex aspect-[5/3] w-full ${n.compile === false ? "opacity-55" : ""} cursor-grab flex-col rounded-[2px] bg-paper text-left shadow-[0_0_0_1px_var(--color-rule),0_10px_22px_-18px_rgba(31,38,34,0.55)] active:cursor-grabbing`}
            >
              <span className="flex items-center gap-2 border-b border-pencil-red/70 px-4 pt-3 pb-1.5">
                <span className="text-[12px] tabular-nums text-graphite">{i + 1}</span>
                {(() => {
                  const label = labelOf(n.label);
                  return label && <span className="h-3 w-1.5 shrink-0 rounded-sm" style={{ background: label.color }} title={label.name} aria-label={label.name} />;
                })()}
                <span className="min-w-0 flex-1 truncate text-[16px] font-medium">{n.title}</span>
                <StatusDot id={n.status} silent />
              </span>
              <span className="index-lines line-clamp-4 flex-1 px-4 pt-[3px] text-[14px] leading-[24px] text-ink/85">
                {n.synopsis}
              </span>
              <span className="px-4 pb-2 text-right text-[11.5px] tabular-nums text-graphite">
                {status(n.status) ? `${status(n.status)!.name}, ` : ""}
                {t("binder.words", { count: wordsOf(n) })}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <section className="mt-10" aria-label={t("board.postits")}>
        <ul className="flex flex-wrap items-start gap-5">
          {postits.map((p, i) => (
            <li
              key={p.id}
              className={`group relative ${p.video !== undefined ? "flex h-auto min-h-44 w-80 flex-col" : "size-44"} ${postitBg[p.color]} ${postitTilt[i % postitTilt.length]} shadow-[0_12px_18px_-14px_rgba(31,38,34,0.6)]`}
            >
              <label htmlFor={p.id} className="sr-only">
                {t("board.postitPlaceholder")}
              </label>
              {p.audio && <VoicePlayer note={p} transcribe={transcribe} onText={(text) => update(p.id, { text })} />}
              {p.video !== undefined && (
                <VideoNote
                  note={p}
                  mediaSrc={mediaSrc}
                  onLink={(video) => update(p.id, { video })}
                  onFile={async (f) => {
                    const id = await addVideoFile?.(f);
                    if (id) update(p.id, { video: `media:${id}` });
                  }}
                />
              )}
              <textarea
                id={p.id}
                value={p.text}
                placeholder={t(p.audio || p.video !== undefined ? "board.voiceCaption" : "board.postitPlaceholder")}
                autoFocus={p.text === "" && !p.audio && p.video === undefined}
                onChange={(e) => update(p.id, { text: e.target.value })}
                className={`w-full resize-none bg-transparent px-4 text-[#1f2622] text-[15px] leading-snug placeholder:text-[#1f2622]/45 focus:outline-none ${p.video !== undefined ? "min-h-16 flex-1 pt-2 pb-3" : p.audio ? "h-[calc(100%-3.5rem)] pt-1 pb-3" : "size-full py-4"}`}
              />
              <button
                type="button"
                onClick={() => onPostitsChange(folder.id, postits.filter((x) => x.id !== p.id))}
                aria-label={t("board.removePostit")}
                title={t("board.removePostit")}
                className="absolute top-1 right-1 rounded p-1 text-[#1f2622]/50 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[#1f2622]"
              >
                <X size={14} />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={addPostit}
              className="flex size-44 flex-col items-center justify-center gap-2 border border-dashed border-graphite/40 text-[13px] text-graphite hover:border-graphite hover:text-ink"
            >
              <Plus size={18} aria-hidden />
              {t("board.addPostit")}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() =>
                onPostitsChange(folder.id, [...postits, { id: `pi-${Date.now()}`, text: "", color: colors[postits.length % colors.length], video: "" }])
              }
              className="flex size-44 flex-col items-center justify-center gap-2 border border-dashed border-graphite/40 text-[13px] text-graphite hover:border-graphite hover:text-ink"
            >
              <Film size={18} aria-hidden />
              {t("board.videoAdd")}
            </button>
          </li>
          <li>
            <VoiceRecorder
              onDone={(audio, seconds) =>
                onPostitsChange(folder.id, [
                  ...postits,
                  { id: `pi-${Date.now()}`, text: "", color: colors[postits.length % colors.length], audio, seconds },
                ])
              }
            />
          </li>
        </ul>
      </section>
      </div>
    </div>
  );
}

interface CardsProps {
  nodes: BinderNode[];
  wordsOf: (n: BinderNode) => number;
  onOpen: (id: string) => void;
  onPatch: (id: string, patch: Partial<BinderNode>) => void;
}

/** One index card, the same on the free board and in the columns by label. */
function Card({ node: n, words }: { node: BinderNode; words: number }) {
  const { t } = useTranslation();
  const label = useLists().label(n.label);
  return (
    <>
      <span className="flex items-center gap-2 border-b border-pencil-red/70 px-3 pt-2.5 pb-1">
        {label && <span className="h-3 w-1.5 shrink-0 rounded-sm" style={{ background: label.color }} title={label.name} aria-label={label.name} />}
        <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">{n.title}</span>
        <StatusDot id={n.status} silent />
      </span>
      <span className="line-clamp-4 flex-1 px-3 pt-1.5 text-[13px] leading-snug text-ink/85">{n.synopsis}</span>
      <span className="px-3 pb-1.5 text-right text-[11.5px] tabular-nums text-graphite">{t("binder.words", { count: words })}</span>
    </>
  );
}
const cardClass = "flex h-36 w-56 cursor-grab flex-col rounded-[2px] bg-paper text-left shadow-[0_0_0_1px_var(--color-rule),0_10px_22px_-18px_rgba(31,38,34,0.55)] active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-ink";

/** Cards anywhere on the table: where they lie says something to the writer, and changes nothing in the book. */
function FreeBoard({ nodes, wordsOf, onOpen, onPatch }: CardsProps) {
  const { t } = useTranslation();
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number; moved?: boolean } | null>(null);
  // A card not placed yet takes its turn in a grid.
  const at = (n: BinderNode, i: number) => (drag?.id === n.id ? drag : (n.pos ?? { x: (i % 4) * 240, y: Math.floor(i / 4) * 164 }));
  const far = nodes.reduce((m, n, i) => ({ x: Math.max(m.x, at(n, i).x + 240), y: Math.max(m.y, at(n, i).y + 260) }), { x: 0, y: 480 });
  const snap = (v: number) => Math.max(0, Math.round(v / 8) * 8);
  return (
    <>
      <p className="mb-4 text-[12.5px] text-graphite">
        {t("board.freeHint")}{" "}
        {nodes.some((n) => n.pos) && (
          <button type="button" onClick={() => nodes.forEach((n) => n.pos && onPatch(n.id, { pos: undefined }))} className="underline underline-offset-2 hover:text-ink">
            {t("board.freeReset")}
          </button>
        )}
      </p>
      <div className="relative" style={{ width: far.x, height: far.y }}>
        {nodes.map((n, i) => {
          const p = at(n, i);
          return (
            <button
              key={n.id}
              type="button"
              aria-label={t("board.open", { title: n.title })}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ id: n.id, dx: e.clientX - p.x, dy: e.clientY - p.y, x: p.x, y: p.y });
              }}
              onPointerMove={(e) => drag?.id === n.id && setDrag({ ...drag, moved: true, x: Math.max(0, e.clientX - drag.dx), y: Math.max(0, e.clientY - drag.dy) })}
              onPointerUp={() => {
                if (drag?.moved) onPatch(n.id, { pos: { x: snap(drag.x), y: snap(drag.y) } });
                setDrag(null);
              }}
              onPointerCancel={() => setDrag(null)}
              onDoubleClick={() => onOpen(n.id)}
              onKeyDown={(e) => {
                const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
                if (e.key === "Enter") onOpen(n.id);
                if (!step) return;
                e.preventDefault();
                onPatch(n.id, { pos: { x: snap(p.x + step[0]), y: snap(p.y + step[1]) } });
              }}
              className={`${cardClass} absolute touch-none ${drag?.id === n.id ? "z-10" : ""}`}
              style={{ left: p.x, top: p.y }}
            >
              <Card node={n} words={wordsOf(n)} />
            </button>
          );
        })}
      </div>
    </>
  );
}

/** A column for each label: dragging a card to another column changes its label, not its place in the book. */
function LabelBoard({ nodes, wordsOf, onOpen, onPatch }: CardsProps) {
  const { t } = useTranslation();
  const { labels, label } = useLists();
  const [over, setOver] = useState<string | null>(null);
  const columns: { id?: string; name: string; color?: string }[] = [...labels, { name: t("binder.edit.noLabel") }];
  if (!labels.length) return <p className="max-w-[56ch] text-graphite">{t("board.labelsNone")}</p>;
  return (
    <div className="flex items-start gap-4">
      {columns.map((c) => (
        <section
          key={c.id ?? ""}
          aria-label={c.name}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(c.id ?? "");
          }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(null);
            const id = e.dataTransfer.getData("text/plain");
            if (nodes.some((n) => n.id === id)) onPatch(id, { label: c.id });
          }}
          className={`min-h-48 w-60 shrink-0 rounded-md p-2 ${over === (c.id ?? "") ? "bg-desk-deep" : ""}`}
        >
          <h2 className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
            <span className="size-2.5 rounded-sm border border-rule" style={{ background: c.color }} aria-hidden />
            {c.name}
          </h2>
          <ul className="space-y-3">
            {nodes
              .filter((n) => label(n.label)?.id === c.id)
              .map((n) => (
                <li key={n.id}>
                  <button type="button" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", n.id)} onDoubleClick={() => onOpen(n.id)} onKeyDown={(e) => e.key === "Enter" && onOpen(n.id)} aria-label={t("board.open", { title: n.title })} className={cardClass}>
                    <Card node={n} words={wordsOf(n)} />
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

/** The tile that records a voice note: tap to start, tap again to keep it. */
function VoiceRecorder({ onDone }: { onDone: (audio: string, seconds: number) => void }) {
  const { t } = useTranslation();
  const [rec, setRec] = useState<null | { stop: () => Promise<Blob>; since: number }>(null);
  const [level, setLevel] = useState(0);
  const [now, setNow] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!rec) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [rec]);

  const toggle = async () => {
    setError(false);
    if (rec) {
      const seconds = (Date.now() - rec.since) / 1000;
      const audio = await rec.stop();
      setRec(null);
      if (audio.size) onDone(await blobToDataUrl(audio), Math.round(seconds));
      return;
    }
    try {
      const stop = await startRecording(setLevel);
      setNow(Date.now());
      setRec({ stop, since: Date.now() });
    } catch {
      setError(true);
    }
  };

  const file = useRef<HTMLInputElement>(null);
  const importAudio = async (f: File) => {
    const url = await blobToDataUrl(f);
    // The length from the file itself; 0 when the browser cannot tell.
    const seconds = await new Promise<number>((resolve) => {
      const a = new Audio();
      a.preload = "metadata";
      a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? Math.round(a.duration) : 0);
      a.onerror = () => resolve(0);
      a.src = url;
    });
    onDone(url, seconds);
  };

  return (
    <div className="relative size-44">
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={!!rec}
      className={`flex size-full flex-col items-center justify-center gap-2 border pb-6 text-[13px] ${
        rec ? "border-pencil-red text-ink" : "border-dashed border-graphite/40 text-graphite hover:border-graphite hover:text-ink"
      }`}
    >
      {rec ? (
        <>
          <span className="flex h-6 items-center gap-[3px]" aria-hidden>
            {[0.5, 0.8, 1, 0.7, 0.45].map((k, i) => (
              <span key={i} className="w-1 rounded-full bg-pencil-red transition-[height]" style={{ height: `${Math.max(3, level * 24 * k)}px` }} />
            ))}
          </span>
          <span className="tabular-nums">{clock((now - rec.since) / 1000)}</span>
          <span className="flex items-center gap-1.5 font-medium">
            <Square size={11} className="fill-current" aria-hidden />
            {t("board.voiceStop")}
          </span>
        </>
      ) : (
        <>
          <Mic size={18} aria-hidden />
          {t("board.voiceRecord")}
          {error && <span className="px-3 text-center text-[12px] text-pencil-red">{t("dictation.noMic")}</span>}
        </>
      )}
    </button>
      {!rec && (
        <>
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="absolute inset-x-0 bottom-3 mx-auto w-fit text-[12px] text-graphite underline-offset-2 hover:text-ink hover:underline"
          >
            {t("board.voiceImport")}
          </button>
          <input
            ref={file}
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importAudio(f);
              e.target.value = "";
            }}
          />
        </>
      )}
    </div>
  );
}

/** Play and pause, a bar to move through the recording, and its transcript on request. */
function VoicePlayer({ note, transcribe, onText }: { note: Postit; transcribe?: (audio: Blob) => Promise<string>; onText: (text: string) => void }) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [length, setLength] = useState(note.seconds ?? 0);
  const total = length || 1;

  const write = async () => {
    if (!transcribe || !note.audio) return;
    setBusy(true);
    setFailed(false);
    try {
      const text = await transcribe(await (await fetch(note.audio)).blob());
      if (text) onText(text);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <div className="px-3 pt-3">
      <audio
        ref={audio}
        src={note.audio}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (!length && Number.isFinite(d)) setLength(Math.round(d));
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
        }}
      />
      <div className="flex items-center gap-2 pr-5 text-[#1f2622]">
        <button
          type="button"
          onClick={() => (playing ? audio.current?.pause() : void audio.current?.play())}
          aria-label={t(playing ? "board.voicePause" : "board.voicePlay")}
          title={t(playing ? "board.voicePause" : "board.voicePlay")}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#1f2622] text-[#f4f1e8]"
        >
          {playing ? <Pause size={13} className="fill-current" aria-hidden /> : <Play size={13} className="ml-0.5 fill-current" aria-hidden />}
        </button>
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={Math.min(at, total)}
          aria-label={t("board.voicePosition")}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (audio.current) audio.current.currentTime = v;
            setAt(v);
          }}
          className="voice-range h-1 min-w-0 flex-1"
        />
        <span className="shrink-0 text-[11.5px] tabular-nums">{clock(playing || at ? at : total)}</span>
      </div>
      {transcribe && !note.text && (
        <button
          type="button"
          onClick={() => void write()}
          disabled={busy}
          className="mt-1 ml-10 flex items-center gap-1 text-[12px] text-[#1f2622]/70 underline-offset-2 hover:text-[#1f2622] hover:underline"
        >
          {busy && <LoaderCircle size={11} className="animate-spin" aria-hidden />}
          {t(busy ? "board.voiceWriting" : failed ? "board.voiceFailed" : "board.voiceTranscribe")}
        </button>
      )}
    </div>
  );
}

/** A video on a note: a player for a link or a file in Materials, or the form to give one. */
function VideoNote({
  note,
  mediaSrc,
  onLink,
  onFile,
}: {
  note: Postit;
  mediaSrc?: (id: string) => string | undefined;
  onLink: (url: string) => void;
  onFile: (f: File) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const v = note.video ?? "";
  const local = v.startsWith("media:") ? mediaSrc?.(v.slice(6)) : undefined;
  const player = !local && v ? embedUrl(v) : null;
  if (local) return <video src={local} controls className="aspect-video w-full bg-black/80" />;
  if (player)
    return (
      <iframe
        src={player}
        title={note.text || t("board.videoAdd")}
        className="aspect-video w-full bg-black/80"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  if (v && !v.startsWith("media:"))
    return (
      <a href={v} target="_blank" rel="noreferrer" className="block truncate px-4 pt-4 text-[13px] text-[#1f2622] underline">
        {v}
      </a>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.trim()) onLink(draft.trim());
      }}
      className="flex flex-col gap-2 px-4 pt-4 text-[#1f2622]"
    >
      <input
        type="url"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t("board.videoLink")}
        aria-label={t("board.videoLink")}
        className="w-full rounded-sm border border-[#1f2622]/25 bg-white/50 px-2 py-1.5 text-[13px] placeholder:text-[#1f2622]/45 focus:border-[#1f2622] focus:outline-none"
      />
      <span className="flex items-center gap-3 text-[12px]">
        <button type="submit" disabled={!draft.trim()} className="rounded-sm bg-[#1f2622] px-2 py-1 text-[#f4f1e8] disabled:opacity-40">
          {t("media.videoSave")}
        </button>
        <button type="button" onClick={() => file.current?.click()} className="underline-offset-2 hover:underline">
          {t("board.videoFile")}
        </button>
      </span>
      <input
        ref={file}
        type="file"
        accept="video/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </form>
  );
}
