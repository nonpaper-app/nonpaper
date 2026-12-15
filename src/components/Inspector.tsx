import { autoSection, sectionTypesOf, type SectionType } from "../project/sections";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Plus, Smile, X } from "lucide-react";
import { matters, type BinderNode } from "../data/sample";
import { StatusDot, useLists } from "../project/lists";
import { DocPicker } from "./DocPicker";
import { Menu } from "./Menu";
import { nodeIcons } from "./nodeIcons";

interface Props {
  /** How the kinds of section look in the book; null where they have no effect (scripts). */
  sectionTypes?: SectionType[] | null;
  node: BinderNode;
  words: number;
  inManuscript: boolean;
  onPatch: (id: string, patch: Partial<BinderNode>) => void;
  onEditLists: () => void;
  /** The first words of its text as a title or a synopsis: the writer's own words, not the AI's. Null when it has none. */
  fromText: { title: string; synopsis: string } | null;
  /** Every document of the project that can be linked to this one. */
  documents: BinderNode[];
  /** Keeps a linked document in sight. */
  onReference: (id: string) => void;
}

const row = "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none";
const box = "flex w-full items-center gap-2 rounded-md border border-rule bg-paper px-2.5 py-1.5 text-left text-[13.5px] hover:border-graphite";

/** The card of the open item: synopsis, status, label, keywords, its target, and whether it goes in the book. */
export function Inspector({ node, sectionTypes, words, inManuscript, onPatch, onEditLists, fromText, documents, onReference }: Props) {
  const { t, i18n } = useTranslation();
  const { statuses, labels, keywords, fields, status, label } = useLists();
  const nf = new Intl.NumberFormat(i18n.language);
  const patch = (p: Partial<BinderNode>) => onPatch(node.id, p);
  const related = (node.related ?? []).flatMap((id) => documents.find((d) => d.id === id) ?? []);
  const on = new Set(node.keywords ?? []);
  const Icon = node.icon ? nodeIcons[node.icon] : undefined;
  const swatch = (color?: string) => <span className="size-2.5 shrink-0 rounded-sm border border-rule" style={{ background: color }} aria-hidden />;

  const automatic = t("sections.automatic", { name: t(`sections.names.${autoSection(node)}`) });

  const choice = (name: string, shown: ReactNode, items: { id: string; name: string; mark: ReactNode }[], value: string | undefined, choose: (id?: string) => void) => (
    <Menu
      label={name}
      align="left"
      triggerClassName={box}
      trigger={
        <>
          {shown}
          <ChevronDown size={13} className="ml-auto text-graphite" aria-hidden />
        </>
      }
    >
      {(close) => (
        <div className="max-h-72 overflow-y-auto">
          {[{ id: undefined, name: name === t("inspector.label") ? t("binder.edit.noLabel") : name === t("inspector.matter") ? t("matter.story") : name === t("sections.item") ? automatic : t("inspector.none"), mark: null }, ...items].map((i) => (
            <button
              key={i.id ?? ""}
              type="button"
              role="menuitemradio"
              aria-checked={value === i.id}
              className={row}
              onClick={() => {
                choose(i.id);
                close();
              }}
            >
              {i.mark}
              <span className="flex-1 truncate">{i.name}</span>
              {value === i.id && <Check size={13} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </Menu>
  );

  return (
    <div className="h-full space-y-5 overflow-y-auto p-4 text-[13.5px]">
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-[16px] leading-snug font-medium">{node.title}</h2>
        <Menu
          label={t("inspector.icon")}
          triggerClassName="rounded-md p-1 text-graphite hover:bg-desk-deep hover:text-ink"
          trigger={Icon ? <Icon size={16} aria-hidden /> : <Smile size={16} aria-hidden />}
        >
          {(close) => (
            <div className="w-64">
              <div className="grid grid-cols-8">
                {Object.entries(nodeIcons).map(([id, I]) => (
                  <button key={id} type="button" role="menuitemradio" aria-checked={node.icon === id} aria-label={t(`icons.${id}`)} title={t(`icons.${id}`)} onClick={() => (patch({ icon: id }), close())} className="grid size-8 place-items-center rounded-md hover:bg-desk-deep aria-checked:bg-ink aria-checked:text-paper">
                    <I size={15} aria-hidden />
                  </button>
                ))}
              </div>
              {node.icon && (
                <button type="button" role="menuitem" className={row} onClick={() => (patch({ icon: undefined }), close())}>
                  {t("inspector.iconNone")}
                </button>
              )}
            </div>
          )}
        </Menu>
      </div>
      {fromText && (
        <p className="!mt-1 flex flex-wrap gap-x-3 text-[12.5px] text-graphite">
          <button type="button" onClick={() => patch({ title: fromText.title })} className="underline underline-offset-2 hover:text-ink">
            {t("inspector.titleFromText")}
          </button>
          <button type="button" onClick={() => patch({ synopsis: fromText.synopsis })} disabled={!!node.synopsis} title={node.synopsis ? t("inspector.synopsisKept") : undefined} className="underline underline-offset-2 hover:text-ink disabled:opacity-40">
            {t("inspector.synopsisFromText")}
          </button>
        </p>
      )}

      <Part label={t("inspector.synopsis")} htmlFor="insp-synopsis">
        <textarea
          id="insp-synopsis"
          value={node.synopsis ?? ""}
          onChange={(e) => patch({ synopsis: e.target.value || undefined })}
          placeholder={t("inspector.synopsisHint")}
          rows={5}
          className="w-full resize-y rounded-md border border-rule bg-paper px-2.5 py-2 text-[14px] leading-snug focus:border-ink focus:outline-none"
        />
      </Part>

      <div className="grid grid-cols-2 gap-3">
        <Part label={t("inspector.status")}>
          {choice(
            t("inspector.status"),
            <>
              <StatusDot id={node.status} silent />
              <span className="truncate">{status(node.status)?.name ?? t("inspector.none")}</span>
            </>,
            statuses.map((s) => ({ id: s.id, name: s.name, mark: <StatusDot id={s.id} silent /> })),
            status(node.status)?.id,
            (id) => patch({ status: id }),
          )}
        </Part>
        <Part label={t("inspector.label")}>
          {choice(
            t("inspector.label"),
            <>
              {label(node.label) && swatch(label(node.label)!.color)}
              <span className="truncate">{label(node.label)?.name ?? t("binder.edit.noLabel")}</span>
            </>,
            labels.map((l) => ({ id: l.id, name: l.name, mark: swatch(l.color) })),
            label(node.label)?.id,
            (id) => patch({ label: id }),
          )}
        </Part>
      </div>

      <Part label={t("inspector.keywords")}>
        <div className="flex flex-wrap gap-1.5">
          {keywords.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={on.has(k.id)}
              onClick={() => {
                const next = on.has(k.id) ? [...on].filter((x) => x !== k.id) : [...on, k.id];
                patch({ keywords: next.length ? next : undefined });
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-rule px-2.5 py-0.5 text-[12.5px] text-graphite hover:border-graphite aria-pressed:border-ink aria-pressed:bg-paper aria-pressed:text-ink"
            >
              {swatch(k.color)}
              {k.name}
            </button>
          ))}
        </div>
        <button type="button" onClick={onEditLists} className="mt-1.5 text-[12.5px] text-graphite underline underline-offset-2 hover:text-ink">
          {t("inspector.editLists")}
        </button>
      </Part>

      {fields.map((f) => {
        const value = node.fields?.[f.id] ?? "";
        const set = (v: string) => {
          const { [f.id]: _old, ...rest } = node.fields ?? {};
          void _old;
          const next = v ? { ...rest, [f.id]: v } : rest;
          patch({ fields: Object.keys(next).length ? next : undefined });
        };
        return f.type === "check" ? (
          <label key={f.id} className="flex items-center gap-2">
            <input type="checkbox" checked={value === "yes"} onChange={(e) => set(e.target.checked ? "yes" : "")} className="accent-ink" />
            {f.name}
          </label>
        ) : (
          <Part key={f.id} label={f.name} htmlFor={`insp-${f.id}`}>
            <input id={`insp-${f.id}`} type={f.type} value={value} onChange={(e) => set(e.target.value)} className="w-full rounded-md border border-rule bg-paper px-2 py-1 focus:border-ink focus:outline-none" />
          </Part>
        );
      })}

      <Part label={t("inspector.target")} htmlFor="insp-target">
        <div className="flex items-center gap-2">
          <input
            id="insp-target"
            type="number"
            min={0}
            step={100}
            value={node.target ?? ""}
            onChange={(e) => patch({ target: Math.max(0, Math.round(Number(e.target.value))) || undefined })}
            className="w-24 rounded-md border border-rule bg-paper px-2 py-1 tabular-nums focus:border-ink focus:outline-none"
          />
          <span className="text-graphite">{node.target ? t("inspector.targetDone", { done: nf.format(words), percent: Math.round((words / node.target) * 100) }) : t("inspector.targetNone", { done: nf.format(words) })}</span>
        </div>
        {!!node.target && <Bar value={words / node.target} />}
      </Part>

      {inManuscript && (
        <div className="space-y-3">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={node.compile !== false} onChange={(e) => patch({ compile: e.target.checked ? undefined : false })} className="accent-ink" />
            {t("inspector.inBook")}
          </label>
          {node.kind === "scene" && (
            <Part label={t("inspector.matter")}>
              {choice(
                t("inspector.matter"),
                <span className="truncate">{t(node.matter ? `matter.${node.matter}` : "matter.story")}</span>,
                matters.map((m) => ({ id: m, name: t(`matter.${m}`), mark: null })),
                node.matter,
                (id) => patch({ matter: id as BinderNode["matter"] }),
              )}
              {node.matter && <p className="mt-1 text-[12px] text-graphite">{t(`matter.where.${node.matter === "acknowledgements" || node.matter === "about" ? "back" : "front"}`)}</p>}
            </Part>
          )}
          {sectionTypes !== null && !node.matter && (node.kind === "scene" || node.kind === "folder") && (
              <Part label={t("sections.item")}>
                {(() => {
                  const types = sectionTypesOf(sectionTypes).map((s) => ({ id: s.id, name: s.name || t(`sections.names.${s.id}`, { defaultValue: t("sections.unnamed") }), mark: null }));
                  const now = types.find((s) => s.id === node.sectionType);
                  return choice(t("sections.item"), <span className="truncate">{now?.name ?? automatic}</span>, types, now?.id, (id) => patch({ sectionType: id }));
                })()}
              </Part>
            )}
        </div>
      )}
      <Part label={t("inspector.related")}>
        {related.length > 0 && (
          <ul className="mb-1.5">
            {related.map((d) => (
              <li key={d.id} className="group flex items-center rounded-md hover:bg-desk-deep">
                <button type="button" onClick={() => onReference(d.id)} title={t("binder.edit.reference")} className="min-w-0 flex-1 truncate px-2 py-1 text-left">
                  {d.title}
                </button>
                <button type="button" onClick={() => patch({ related: node.related!.filter((x) => x !== d.id) })} aria-label={t("inspector.relatedRemove", { title: d.title })} className="rounded p-1 text-graphite hover:text-ink">
                  <X size={13} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <DocPicker
          label={t("inspector.relatedAdd")}
          documents={documents.filter((d) => d.id !== node.id && !node.related?.includes(d.id))}
          onPick={(id) => patch({ related: [...(node.related ?? []), id] })}
          triggerClassName="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[13px] text-graphite hover:bg-desk-deep hover:text-ink"
          trigger={
            <>
              <Plus size={14} aria-hidden />
              {t("inspector.relatedAdd")}
            </>
          }
        />
      </Part>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={!!node.bookmarked} onChange={(e) => patch({ bookmarked: e.target.checked || undefined })} className="accent-ink" />
        {t("inspector.bookmarked")}
      </label>
    </div>
  );
}

function Part({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  const Tag = htmlFor ? "label" : "p";
  return (
    <div className="min-w-0">
      <Tag {...(htmlFor && { htmlFor })} className="mb-1 block text-[12px] font-semibold text-graphite">
        {label}
      </Tag>
      {children}
    </div>
  );
}

/** How much of a target is written, from 0 to 1. */
export function Bar({ value, className = "mt-2" }: { value: number; className?: string }) {
  return (
    <span className={`block h-1 overflow-hidden rounded-full bg-desk-deep ${className}`} aria-hidden>
      <span className="block h-full bg-ink" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </span>
  );
}
