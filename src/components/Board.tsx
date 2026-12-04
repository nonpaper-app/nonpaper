import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import type { BinderNode, Postit, PostitColor, SceneStatus } from "../data/sample";

const postitBg: Record<PostitColor, string> = {
  yellow: "bg-[#f4e9a6]",
  blue: "bg-[#d9e3f4]",
  pink: "bg-[#f3d9d6]",
};
const postitTilt = ["-rotate-1", "rotate-[0.6deg]", "-rotate-[0.4deg]", "rotate-1"];
const colors: PostitColor[] = ["yellow", "blue", "pink"];

const statusDot: Record<SceneStatus, string> = {
  todo: "border border-graphite/60",
  draft: "border border-graphite bg-[linear-gradient(90deg,var(--color-graphite)_50%,transparent_50%)]",
  revision: "bg-pencil-red",
  final: "bg-ink",
};

interface Props {
  folder: BinderNode;
  wordCounts: Record<string, number>;
  postits: Postit[];
  onOpen: (id: string) => void;
  onReorder: (folderId: string, fromIndex: number, toIndex: number) => void;
  onPostitsChange: (folderId: string, postits: Postit[]) => void;
}

/**
 * The board: a folder's documents as index cards
 * (red line at the top, blue lines), plus free sticky notes.
 */
export function Board({ folder, wordCounts, postits, onOpen, onReorder, onPostitsChange }: Props) {
  const { t } = useTranslation();
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const children = folder.children ?? [];

  const wordsOf = (n: BinderNode): number =>
    n.kind === "folder" ? (n.children ?? []).reduce((s, c) => s + wordsOf(c), 0) : (wordCounts[n.id] ?? 0);

  const addPostit = () =>
    onPostitsChange(folder.id, [
      ...postits,
      { id: `pi-${Date.now()}`, text: "", color: colors[postits.length % colors.length] },
    ]);

  return (
    <div className="mx-auto max-w-[68rem]">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] leading-tight font-medium">{folder.title}</h1>
          {folder.synopsis && (
            <p className="mt-1 max-w-[62ch] font-book text-[15px] text-graphite italic">{folder.synopsis}</p>
          )}
        </div>
        <p className="text-[12.5px] text-graphite">{t("board.intro")}</p>
      </header>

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
              className="index-card flex aspect-[5/3] w-full cursor-grab flex-col rounded-[2px] bg-paper text-left shadow-[0_0_0_1px_var(--color-rule),0_10px_22px_-18px_rgba(31,38,34,0.55)] active:cursor-grabbing"
            >
              <span className="flex items-center gap-2 border-b border-pencil-red/70 px-4 pt-3 pb-1.5">
                <span className="text-[12px] tabular-nums text-graphite">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-book text-[16px] font-medium">{n.title}</span>
                {n.status && <span className={`size-2 shrink-0 rounded-full ${statusDot[n.status]}`} />}
              </span>
              <span className="index-lines line-clamp-4 flex-1 px-4 pt-[3px] font-book text-[14px] leading-[24px] text-ink/85">
                {n.synopsis}
              </span>
              <span className="px-4 pb-2 text-right text-[11.5px] tabular-nums text-graphite">
                {n.status ? t(`status.${n.status}`) + ", " : ""}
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
              className={`group relative size-44 ${postitBg[p.color]} ${postitTilt[i % postitTilt.length]} shadow-[0_12px_18px_-14px_rgba(31,38,34,0.6)]`}
            >
              <label htmlFor={p.id} className="sr-only">
                {t("board.postitPlaceholder")}
              </label>
              <textarea
                id={p.id}
                value={p.text}
                placeholder={t("board.postitPlaceholder")}
                autoFocus={p.text === ""}
                onChange={(e) =>
                  onPostitsChange(
                    folder.id,
                    postits.map((x) => (x.id === p.id ? { ...x, text: e.target.value } : x)),
                  )
                }
                className="size-full resize-none bg-transparent p-4 font-book text-[#1f2622] text-[15px] leading-snug placeholder:text-ink/40 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onPostitsChange(folder.id, postits.filter((x) => x.id !== p.id))}
                aria-label={t("board.removePostit")}
                title={t("board.removePostit")}
                className="absolute top-1 right-1 rounded p-1 text-ink/50 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-ink"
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
        </ul>
      </section>
    </div>
  );
}
