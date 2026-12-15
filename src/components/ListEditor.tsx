import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { LIST_COLORS, StatusDot, type ListItem } from "../project/lists";

/** Edits one of the project's lists (statuses, labels, keywords): name, colour, order, add, remove. */
export function ListEditor({ title, hint, prefix, items, onChange }: { title: string; hint: string; prefix: string; items: ListItem[]; onChange: (items: ListItem[]) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const patch = (id: string, change: Partial<ListItem>) => onChange(items.map((i) => (i.id === id ? { ...i, ...change } : i)));
  const move = (k: number, by: number) => {
    const next = [...items];
    [next[k], next[k + by]] = [next[k + by], next[k]];
    onChange(next);
  };
  const icon = "rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink disabled:opacity-30";
  return (
    <section className="mb-7">
      <h3 className="text-[14px] font-medium">{title}</h3>
      <p className="mb-2 text-[12.5px] text-graphite">{hint}</p>
      <ul className="divide-y divide-rule border-y border-rule">
        {items.map((it, k) => (
          <li key={it.id} className="flex items-center gap-2 py-1">
            {/* A status that came with Nonpaper shows its mark until the writer gives it a colour. */}
            <span className="relative grid size-6 shrink-0 place-items-center">
            {!it.color && <StatusDot id={it.id} silent />}
            <input
              type="color"
              value={it.color || "#8a8a8a"}
              onChange={(e) => patch(it.id, { color: e.target.value })}
              aria-label={t("lists.color", { name: it.name })}
              className={`size-6 cursor-pointer border-0 bg-transparent p-0 ${it.color ? "" : "absolute inset-0 opacity-0"}`}
            />
            </span>
            <input
              value={it.name}
              onChange={(e) => patch(it.id, { name: e.target.value })}
              aria-label={t("lists.name")}
              className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-1 text-[13.5px] hover:bg-desk-deep focus:bg-paper focus:shadow-[0_0_0_1px_var(--color-rule)] focus:outline-none"
            />
            <button type="button" className={icon} disabled={k === 0} onClick={() => move(k, -1)} aria-label={t("lists.up", { name: it.name })}>
              <ArrowUp size={14} />
            </button>
            <button type="button" className={icon} disabled={k === items.length - 1} onClick={() => move(k, 1)} aria-label={t("lists.down", { name: it.name })}>
              <ArrowDown size={14} />
            </button>
            <button type="button" className={icon} onClick={() => onChange(items.filter((i) => i.id !== it.id))} aria-label={t("lists.remove", { name: it.name })}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onChange([...items, { id: `${prefix}-${Date.now().toString(36)}`, name: name.trim(), color: LIST_COLORS[items.length % LIST_COLORS.length] }]);
          setName("");
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("lists.new")}
          aria-label={`${title}: ${t("lists.new")}`}
          className="w-56 rounded-md border border-rule bg-transparent px-2 py-1 text-[13.5px] focus:border-ink focus:outline-none"
        />
        <button type="submit" disabled={!name.trim()} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] hover:bg-desk-deep disabled:opacity-40">
          <Plus size={14} aria-hidden />
          {t("lists.add")}
        </button>
      </form>
    </section>
  );
}
