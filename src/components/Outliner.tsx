import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BookX, Check, ChevronDown, ChevronRight, Columns3 } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { StatusDot, useLists } from "../project/lists";
import { Bar } from "./Inspector";
import { Menu } from "./Menu";

export const outlineColumns = ["synopsis", "status", "label", "keywords", "words", "target", "when", "book"] as const;
/** A built-in column, or `field:<id>` for one of the writer's own fields. */
export type OutlineColumn = (typeof outlineColumns)[number] | `field:${string}`;
export const outlineDefault: OutlineColumn[] = ["synopsis", "status", "label", "words"];

interface Props {
  nodes: BinderNode[];
  wordsOf: (n: BinderNode) => number;
  columns: OutlineColumn[];
  onColumns: (c: OutlineColumn[]) => void;
  onOpen: (id: string) => void;
  onPatch: (id: string, patch: Partial<BinderNode>) => void;
}

const item = "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none";
const field = "w-full rounded-sm bg-transparent px-1 py-0.5 hover:bg-desk-deep focus:bg-paper focus:shadow-[0_0_0_1px_var(--color-rule)] focus:outline-none";

/** The outline: parts, chapters and scenes as rows, with the columns the writer picks; titles and synopses are edited in place. */
export function Outliner({ nodes, wordsOf, columns, onColumns, onOpen, onPatch }: Props) {
  const { t, i18n } = useTranslation();
  const { statuses, labels, keywords, fields, status, label } = useLists();
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const nf = new Intl.NumberFormat(i18n.language);
  const every: OutlineColumn[] = [...outlineColumns, ...fields.map((f) => `field:${f.id}` as const)];
  const shown = every.filter((c) => columns.includes(c));
  const fieldOf = (c: OutlineColumn) => fields.find((f) => `field:${f.id}` === c);
  const nameOf = (c: OutlineColumn) => fieldOf(c)?.name ?? t(`outline.columns.${c}`);

  const rows: { node: BinderNode; depth: number }[] = [];
  const walk = (list: BinderNode[], depth: number) => {
    for (const n of list) {
      rows.push({ node: n, depth });
      if (n.children && !closed.has(n.id)) walk(n.children, depth + 1);
    }
  };
  walk(nodes, 0);

  const pick = (name: string, current: React.ReactNode, items: { id?: string; name: string; mark?: React.ReactNode }[], value: string | undefined, choose: (id?: string) => void) => (
    <Menu
      label={name}
      align="left"
      triggerClassName="inline-flex max-w-full items-center gap-1.5 rounded px-1 py-0.5 hover:bg-desk-deep"
      trigger={current}
    >
      {(close) =>
        [{ name: name === t("inspector.label") ? t("binder.edit.noLabel") : t("inspector.none") } as (typeof items)[number], ...items].map((i) => (
          <button
            key={i.id ?? ""}
            type="button"
            role="menuitemradio"
            aria-checked={value === i.id}
            className={item}
            onClick={() => {
              choose(i.id);
              close();
            }}
          >
            {i.mark}
            <span className="flex-1 truncate">{i.name}</span>
            {value === i.id && <Check size={13} aria-hidden />}
          </button>
        ))
      }
    </Menu>
  );
  const none = <span className="text-graphite/60">{"–"}</span>;

  const cell = (n: BinderNode, c: OutlineColumn) => {
    const words = wordsOf(n);
    const f = fieldOf(c);
    if (f) {
      const value = n.fields?.[f.id] ?? "";
      const set = (v: string) => {
        const { [f.id]: _old, ...rest } = n.fields ?? {};
        void _old;
        const next = v ? { ...rest, [f.id]: v } : rest;
        onPatch(n.id, { fields: Object.keys(next).length ? next : undefined });
      };
      return f.type === "check" ? (
        <input type="checkbox" checked={value === "yes"} onChange={(e) => set(e.target.checked ? "yes" : "")} aria-label={`${f.name}: ${n.title}`} className="accent-ink" />
      ) : (
        <input type={f.type} value={value} onChange={(e) => set(e.target.value)} aria-label={`${f.name}: ${n.title}`} className={field} />
      );
    }
    switch (c) {
      case "synopsis":
        return (
          <textarea
            value={n.synopsis ?? ""}
            rows={Math.min(4, Math.max(1, Math.ceil((n.synopsis ?? "").length / 46)))}
            onChange={(e) => onPatch(n.id, { synopsis: e.target.value || undefined })}
            aria-label={t("outline.synopsisOf", { title: n.title })}
            className={`${field} resize-none leading-snug`}
          />
        );
      case "status":
        return pick(
          t("inspector.status"),
          status(n.status) ? (
            <>
              <StatusDot id={n.status} silent />
              <span className="truncate">{status(n.status)!.name}</span>
            </>
          ) : (
            none
          ),
          statuses.map((s) => ({ id: s.id, name: s.name, mark: <StatusDot id={s.id} silent /> })),
          status(n.status)?.id,
          (id) => onPatch(n.id, { status: id }),
        );
      case "label": {
        const l = label(n.label);
        const mark = (color: string) => <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} aria-hidden />;
        return pick(
          t("inspector.label"),
          l ? (
            <>
              {mark(l.color)}
              <span className="truncate">{l.name}</span>
            </>
          ) : (
            none
          ),
          labels.map((x) => ({ id: x.id, name: x.name, mark: mark(x.color) })),
          l?.id,
          (id) => onPatch(n.id, { label: id }),
        );
      }
      case "keywords":
        return <span className="text-[12.5px]">{keywords.filter((k) => n.keywords?.includes(k.id)).map((k) => k.name).join(", ")}</span>;
      case "words":
        return <span className="block text-right tabular-nums">{nf.format(words)}</span>;
      case "target":
        return (
          <span className="block">
            <input
              type="number"
              min={0}
              step={100}
              value={n.target ?? ""}
              onChange={(e) => onPatch(n.id, { target: Math.max(0, Math.round(Number(e.target.value))) || undefined })}
              aria-label={t("outline.targetOf", { title: n.title })}
              className={`${field} text-right tabular-nums`}
            />
            {!!n.target && <Bar value={words / n.target} className="mt-0.5" />}
          </span>
        );
      case "when":
        return <span className="tabular-nums">{n.when?.replace("T", " ") ?? ""}</span>;
      case "book":
        return (
          <input
            type="checkbox"
            checked={n.compile !== false}
            onChange={(e) => onPatch(n.id, { compile: e.target.checked ? undefined : false })}
            aria-label={t("outline.inBookOf", { title: n.title })}
            className="accent-ink"
          />
        );
    }
  };
  const widths: Record<string, string> = { synopsis: "minmax(9rem,2fr)", status: "7rem", label: "7rem", keywords: "9rem", words: "4rem", target: "6rem", when: "8.5rem", book: "4rem" };
  const template = `minmax(9rem,1.4fr) ${shown.map((c) => widths[c] ?? "8.5rem").join(" ")} 2rem`;

  if (!nodes.length) return <p className="text-graphite">{t("board.empty")}</p>;
  return (
    <div className="min-w-fit rounded-[2px] bg-paper shadow-[0_0_0_1px_var(--color-rule)]">
      <div role="table" aria-label={t("boardModes.outline")} className="pb-1 text-[13.5px]">
        <div role="row" className="grid items-center gap-x-3 border-b border-rule px-3 py-2 text-[12px] font-semibold text-graphite" style={{ gridTemplateColumns: template }}>
          <span role="columnheader">{t("outline.title")}</span>
          {shown.map((c) => (
            <span key={c} role="columnheader" className={c === "words" || c === "target" ? "text-right" : ""}>
              {nameOf(c)}
            </span>
          ))}
          <Menu label={t("outline.choose")} triggerClassName="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink" trigger={<Columns3 size={14} aria-hidden />}>
            {() =>
              every.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={columns.includes(c)}
                  className={`${item} font-normal`}
                  onClick={() => onColumns(columns.includes(c) ? columns.filter((x) => x !== c) : [...columns, c])}
                >
                  <span className="flex-1 text-ink">{nameOf(c)}</span>
                  {columns.includes(c) && <Check size={13} aria-hidden />}
                </button>
              ))
            }
          </Menu>
        </div>
        {rows.map(({ node: n, depth }) => (
          <div
            key={n.id}
            role="row"
            className={`grid items-start gap-x-3 border-b border-rule/60 px-3 py-1.5 last:border-0 ${n.compile === false ? "opacity-55" : ""}`}
            style={{ gridTemplateColumns: template }}
          >
            <span role="cell" className="flex min-w-0 items-center gap-1" style={{ paddingLeft: depth * 16 }}>
              {n.children ? (
                <button
                  type="button"
                  aria-expanded={!closed.has(n.id)}
                  aria-label={t(closed.has(n.id) ? "binder.expand" : "binder.collapse", { title: n.title })}
                  onClick={() =>
                    setClosed((s) => {
                      const next = new Set(s);
                      if (!next.delete(n.id)) next.add(n.id);
                      return next;
                    })
                  }
                  className="rounded p-0.5 text-graphite hover:text-ink"
                >
                  {closed.has(n.id) ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                </button>
              ) : (
                <span className="w-[18px] shrink-0" />
              )}
              <input
                value={n.title}
                onChange={(e) => onPatch(n.id, { title: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && onOpen(n.id)}
                aria-label={t("outline.titleOf", { title: n.title })}
                className={`${field} truncate ${n.children ? "font-medium" : ""}`}
              />
              {n.compile === false && <BookX size={12} className="shrink-0 text-graphite" aria-label={t("binder.edit.outOfBook")} />}
            </span>
            {shown.map((c) => (
              <span key={c} role="cell" className="min-w-0 py-0.5">
                {cell(n, c)}
              </span>
            ))}
            <button type="button" onClick={() => onOpen(n.id)} aria-label={t("board.open", { title: n.title })} title={t("board.open", { title: n.title })} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
              <ChevronRight size={14} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A folder's scenes one after the other, as the reader will meet them: to reread, not to write. */
export function Continuous({ nodes, html, onOpen }: { nodes: BinderNode[]; html: (id: string) => string; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const walk = (list: BinderNode[]): React.ReactNode =>
    list.map((n) =>
      n.kind === "folder" ? (
        <section key={n.id}>
          <h2 className="mt-12 mb-5 font-book text-[24px]">{n.title}</h2>
          {html(n.id) && <div className="ProseMirror mb-10 !min-h-0 !whitespace-normal" dangerouslySetInnerHTML={{ __html: html(n.id) }} />}
          {walk(n.children ?? [])}
        </section>
      ) : n.kind === "scene" ? (
        <section key={n.id} className="mb-10">
          <button type="button" onClick={() => onOpen(n.id)} className="mb-2 text-[12.5px] text-graphite hover:text-ink hover:underline" title={t("board.open", { title: n.title })}>
            {n.title}
          </button>
          <div className="ProseMirror !min-h-0 !whitespace-normal" dangerouslySetInnerHTML={{ __html: html(n.id) }} />
        </section>
      ) : null,
    );
  return <article className="manuscript sheet mx-auto max-w-[46rem] rounded-[2px] bg-paper px-[clamp(1.5rem,6vw,5rem)] pt-8 pb-16">{nodes.length ? walk(nodes) : t("board.empty")}</article>;
}
