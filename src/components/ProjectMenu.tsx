import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Clapperboard, ChevronDown, FileDown, FilePlus2, FolderOpen, History, Save, NotebookPen } from "lucide-react";
import type { ProjectKind } from "../project/format";
import { canUseFolders } from "../project/format";
import { Menu } from "./Menu";

export type SaveStatus = "sample" | "pending" | "saving" | "saved" | "error";

interface Props {
  title: string;
  isSample: boolean;
  kind: ProjectKind;
  onExport: () => void;
  reopenName?: string;
  onRename: (title: string) => void;
  actions: {
    saveAs: (title: string) => Promise<void>;
    create: (title: string, kind: ProjectKind) => Promise<void>;
    sample: (kind: ProjectKind) => void;
    open: () => Promise<void>;
    reopen: () => Promise<void>;
  };
  notAProject: (e: unknown) => boolean;
}

/** The project title in the header: click it to rename, create, open or save a `.non` project. */
export function ProjectMenu({ title, isSample, kind, onExport, reopenName, onRename, actions, notAProject }: Props) {
  const { t } = useTranslation();
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState<ProjectKind>("novel");
  const [error, setError] = useState<string | null>(null);
  const supported = canUseFolders();

  const run = (fn: () => Promise<void>, close: () => void) => async () => {
    setError(null);
    try {
      await fn();
      close();
    } catch (e) {
      // Closing the folder picker is not an error.
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(notAProject(e) ? t("project.notAProject") : t("project.failed"));
    }
  };

  const item =
    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus-visible:bg-desk-deep disabled:opacity-40";

  return (
    <Menu
      label={t("project.menu")}
      align="left"
      triggerClassName="inline-flex max-w-72 items-center gap-1 rounded-md px-1.5 py-0.5 text-[13.5px] text-graphite hover:bg-desk-deep hover:text-ink aria-expanded:bg-desk-deep"
      trigger={
        <>
          <span className="truncate">{title}</span>
          {kind === "screenplay" && <Clapperboard size={13} className="shrink-0" aria-label={t("project.kinds.screenplay")} />}
          {isSample && <span className="shrink-0 rounded bg-desk-deep px-1 text-[11px]">{t("project.sampleBadge")}</span>}
          <ChevronDown size={13} className="shrink-0" aria-hidden />
        </>
      }
    >
      {(close) => (
        <div className="w-80">
          <label className="block px-2 pt-1 text-[12px] font-semibold text-graphite" htmlFor="project-title">
            {t("project.title")}
          </label>
          <input
            id="project-title"
            role="menuitem"
            value={title}
            onChange={(e) => onRename(e.target.value)}
            className="mx-2 mt-1 mb-2 w-[calc(100%-1rem)] rounded-md border border-rule bg-transparent px-2 py-1 font-display text-[15px] focus:border-pencil-blue focus:outline-none"
          />

          {!supported && <p className="mx-2 mb-2 rounded-md bg-red-wash px-2 py-1.5 text-[12.5px]">{t("project.unsupported")}</p>}

          {reopenName && (
            <button type="button" role="menuitem" disabled={!supported} onClick={run(actions.reopen, close)} className={`${item} font-medium`}>
              <History size={15} className="text-pencil-blue" aria-hidden />
              {t("project.reopen", { name: reopenName })}
            </button>
          )}
          {isSample && (
            <button type="button" role="menuitem" disabled={!supported} onClick={run(() => actions.saveAs(title), close)} className={item}>
              <Save size={15} className="text-graphite" aria-hidden />
              <span>
                {t("project.saveSample")}
                <span className="block text-[12px] text-graphite">{t("project.saveSampleHint", { name: `${title}.non` })}</span>
              </span>
            </button>
          )}
          <button type="button" role="menuitem" disabled={!supported} onClick={run(actions.open, close)} className={item}>
            <FolderOpen size={15} className="text-graphite" aria-hidden />
            {t("project.open")}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onExport();
            }}
            className={item}
          >
            <FileDown size={15} className="text-graphite" aria-hidden />
            {t("export.menu")}
            <kbd className="ml-auto font-sans text-[12px] text-graphite">⌘E</kbd>
          </button>

          <div className="mt-1.5 border-t border-rule px-2 pt-2 pb-1">
            <p className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-graphite">
              <FilePlus2 size={13} aria-hidden />
              {t("project.new")}
            </p>
            <div role="radiogroup" aria-label={t("project.kind")} className="mb-1.5 flex rounded-lg bg-desk-deep p-0.5">
              {(["novel", "essay", "screenplay"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={newKind === k}
                  onClick={() => setNewKind(k)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[13px] ${
                    newKind === k ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"
                  }`}
                >
                  {k === "novel" ? <BookOpen size={14} aria-hidden /> : k === "essay" ? <NotebookPen size={14} aria-hidden /> : <Clapperboard size={14} aria-hidden />}
                  {t(`project.kinds.${k}`)}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => actions.create(newTitle.trim() || t("project.untitled"), newKind), close)();
              }}
              className="flex gap-1.5"
            >
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t("project.newPlaceholder")}
                aria-label={t("project.newPlaceholder")}
                className="min-w-0 flex-1 rounded-md border border-rule bg-transparent px-2 py-1 text-[13.5px] focus:border-pencil-blue focus:outline-none"
              />
              <button type="submit" disabled={!supported} className="rounded-md bg-ink px-2.5 py-1 text-[13px] font-medium text-paper disabled:opacity-40">
                {t("project.create")}
              </button>
            </form>
            <p className="mt-1.5 text-[11.5px] text-graphite">{t("project.where")}</p>
          </div>
          <div className="mt-1.5 border-t border-rule px-2 pt-2 pb-1">
            <p className="mb-1 text-[12px] font-semibold text-graphite">{t("project.samples")}</p>
            <div className="flex gap-1.5">
              {(["novel", "screenplay"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    actions.sample(k);
                    close();
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep"
                >
                  {k === "novel" ? <BookOpen size={14} aria-hidden /> : <Clapperboard size={14} aria-hidden />}
                  {t(`project.kinds.${k}`)}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="mx-2 mt-1 mb-1 text-[12.5px] text-pencil-red">{error}</p>}
        </div>
      )}
    </Menu>
  );
}
