import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { BinderNode } from "../data/sample";
import { Menu } from "./Menu";

/** A menu to choose a document of the project, with a field to find it by title. */
export function DocPicker({ label, trigger, triggerClassName, documents, onPick }: { label: string; trigger: ReactNode; triggerClassName?: string; documents: BinderNode[]; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  const [find, setFind] = useState("");
  const q = find.trim().toLocaleLowerCase();
  return (
    <Menu label={label} align="left" triggerClassName={triggerClassName} trigger={trigger}>
      {(close) => (
        <div className="w-64">
          <input role="menuitem" value={find} onChange={(e) => setFind(e.target.value)} placeholder={t("binder.filter")} aria-label={t("binder.filter")} className="mb-1 w-full rounded-md border border-rule bg-transparent px-2 py-1 text-[13px] focus:border-ink focus:outline-none" />
          <div className="max-h-56 overflow-y-auto">
            {documents
              .filter((d) => d.title.toLocaleLowerCase().includes(q))
              .slice(0, 100)
              .map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none"
                  onClick={() => {
                    onPick(d.id);
                    setFind("");
                    close();
                  }}
                >
                  <span className="truncate">{d.title}</span>
                </button>
              ))}
          </div>
        </div>
      )}
    </Menu>
  );
}
