import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";

/** The project's own lists: statuses, labels and keywords, each with a name and a colour. */
export interface ListItem {
  id: string;
  name: string;
  /** "#rrggbb"; empty for the four statuses a project starts with, which have their own dots. */
  color: string;
}
/** A field of the writer's own, on every item: the point of view, a date, "checked". */
export interface FieldDef {
  id: string;
  name: string;
  type: "text" | "date" | "check";
}
export interface Lists {
  fields: FieldDef[];
  statuses: ListItem[];
  labels: ListItem[];
  keywords: ListItem[];
}

/** The statuses of a project that has not changed them; their names come from the interface's language. */
export const defaultStatuses: ListItem[] = ["todo", "draft", "revision", "final"].map((id) => ({ id, name: "", color: "" }));

/** Colours new items take in turn: distinct from each other on light and dark paper. */
export const LIST_COLORS = ["#d9534f", "#e08e2b", "#c9a500", "#4a9d4a", "#3a87c8", "#8e6bbf", "#8a8a8a"];

const ListsContext = createContext<Lists>({ statuses: defaultStatuses, labels: [], keywords: [], fields: [] });
export const ListsProvider = ListsContext.Provider;

/** The project's lists, with every name ready to show. */
export function useLists() {
  const { t } = useTranslation();
  const lists = useContext(ListsContext);
  const named = (s: ListItem) => ({ ...s, name: s.name || t(`status.${s.id}`, { defaultValue: s.id }) });
  const statuses = lists.statuses.map(named);
  return {
    ...lists,
    statuses,
    /** Undefined for a status that was removed from the list: the item then shows none. */
    status: (id?: string) => statuses.find((s) => s.id === id),
    label: (id?: string) => lists.labels.find((l) => l.id === id),
  };
}

// A starting status reads from the dot's fill, not just its colour.
const fills: Record<string, string> = {
  todo: "border border-graphite/60",
  draft: "border border-graphite bg-[linear-gradient(90deg,var(--color-graphite)_50%,transparent_50%)]",
  revision: "bg-pencil-red",
  final: "bg-ink",
};

export function StatusDot({ id, className = "", silent = false }: { id?: string; className?: string; silent?: boolean }) {
  const status = useLists().status(id);
  if (!status) return null;
  return (
    <span
      className={`size-2 shrink-0 rounded-full ${status.color ? "" : (fills[status.id] ?? "border border-graphite")} ${className}`}
      style={status.color ? { background: status.color } : undefined}
      {...(silent ? { "aria-hidden": true } : { title: status.name, "aria-label": status.name, role: "img" })}
    />
  );
}
