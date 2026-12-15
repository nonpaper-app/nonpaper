import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LayoutPanelLeft, X } from "lucide-react";
import { Menu } from "./Menu";

/** How the window is arranged, saved under a name on this computer. */
export interface WindowLayout {
  name: string;
  binder: boolean;
  panel: boolean;
  tab: string;
  mode: string;
  board: string;
  beside: boolean;
}
const KEY = "nonpaper-layouts";
const load = (): WindowLayout[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((l) => typeof l?.name === "string") : [];
  } catch {
    return [];
  }
};

export function LayoutsMenu({ current, onApply }: { current: () => Omit<WindowLayout, "name">; onApply: (l: WindowLayout) => void }) {
  const { t } = useTranslation();
  const [list, setList] = useState(load);
  const [name, setName] = useState("");
  const keep = (next: WindowLayout[]) => {
    setList(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  return (
    <Menu label={t("layouts.title")} triggerClassName="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink" trigger={<LayoutPanelLeft size={16} aria-hidden />}>
      {(close) => (
        <div className="w-64 whitespace-normal">
          {!list.length && <p className="px-2.5 py-1.5 text-[12.5px] text-graphite">{t("layouts.none")}</p>}
          {list.map((l) => (
            <div key={l.name} className="flex items-center rounded-md hover:bg-desk-deep">
              <button type="button" role="menuitem" onClick={() => (close(), onApply(l))} className="min-w-0 flex-1 truncate px-2.5 py-1.5 text-left text-[13.5px]">
                {l.name}
              </button>
              <button type="button" onClick={() => keep(list.filter((x) => x.name !== l.name))} aria-label={t("layouts.remove", { name: l.name })} className="rounded p-1 text-graphite hover:text-ink">
                <X size={13} aria-hidden />
              </button>
            </div>
          ))}
          <form
            className="mt-1 flex gap-1.5 border-t border-rule px-1 pt-2 pb-1"
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim();
              if (!n) return;
              keep([...list.filter((l) => l.name !== n), { name: n, ...current() }]);
              setName("");
              close();
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("layouts.name")} aria-label={t("layouts.name")} className="min-w-0 flex-1 rounded-md border border-rule bg-transparent px-2 py-1 text-[13px] focus:border-ink focus:outline-none" />
            <button type="submit" disabled={!name.trim()} className="rounded-md bg-ink px-2.5 py-1 text-[12.5px] text-paper disabled:opacity-40">
              {t("layouts.save")}
            </button>
          </form>
        </div>
      )}
    </Menu>
  );
}
