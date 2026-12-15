import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileDown, FileUp, Trash2, X } from "lucide-react";
import type { Section } from "../data/sample";
import { download, fileName } from "../export/source";
import { builtinTemplate, builtinTemplates, dropTemplate, keepTemplate, listTemplates, readTemplate, templateFile, type BuiltinText, type Template, type TemplateParts } from "../project/templates";
import { flattenNodes } from "../project/pieces";

interface Props {
  mode: "new" | "save";
  /** The open project's title, to name its template. */
  title: string;
  onCreate: (t: Template, title: string) => Promise<void>;
  /** The open project as a template. */
  onMake: (name: string, parts: TemplateParts) => Promise<Template>;
  onClose: () => void;
}

const input = "rounded-md border border-rule bg-transparent px-2.5 py-1.5 text-[14px] focus:border-ink focus:outline-none";
const strong = "rounded-md bg-ink px-3.5 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40";

/** Starts a project from a template, or keeps the open project as one. */
export function TemplatesDialog({ mode, title, onCreate, onMake, onClose }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [own, setOwn] = useState<Template[]>([]);
  const [picked, setPicked] = useState<string>(`builtin:${builtinTemplates[0]}`);
  const [name, setName] = useState(mode === "save" ? title : "");
  const [parts, setParts] = useState<TemplateParts>({ scenes: false, sheets: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    listTemplates().then(setOwn, (e) => console.error(e));
  }, []);
  const ready = builtinTemplates.map((id) => {
    const text = t(`templates.builtin.${id}`, { returnObjects: true }) as BuiltinText;
    return { ...builtinTemplate(id, text), hint: text.hint };
  });
  const chosen: Template | undefined = [...ready, ...own].find((x) => x.id === picked);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      // Closing the folder picker is not an error.
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        console.error(e);
        setError(t("templates.failed"));
      }
    } finally {
      setBusy(false);
    }
  };
  const card = (x: Template, hint: string) => (
    <button
      key={x.id}
      type="button"
      role="radio"
      aria-checked={picked === x.id}
      onClick={() => setPicked(x.id)}
      className="rounded-md px-3 py-2 text-left shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep aria-checked:bg-desk-deep aria-checked:shadow-[0_0_0_1.5px_var(--color-ink)]"
    >
      <span className="block font-medium">{x.name}</span>
      <span className="block text-[12.5px] leading-snug text-graphite">{hint}</span>
    </button>
  );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="templates-title"
      className="m-auto w-[min(46rem,calc(100vw-2rem))] rounded-xl bg-paper p-0 text-[13.5px] text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_60px_-30px_rgb(0_0_0/0.5)] backdrop:bg-ink/25"
    >
      <div className="max-h-[88vh] overflow-y-auto p-6">
        <div className="mb-4 flex items-start">
          <h2 id="templates-title" className="flex-1 text-[20px] font-medium">{t(mode === "save" ? "templates.saveTitle" : "templates.newTitle")}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label={t("templates.close")} className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink">
            <X size={17} aria-hidden />
          </button>
        </div>
        {mode === "save" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await keepTemplate(await onMake(name.trim(), parts));
                ref.current?.close();
              });
            }}
          >
            <p className="mb-4 max-w-[62ch] text-graphite">{t("templates.saveIntro")}</p>
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold text-graphite">{t("templates.name")}</span>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className={`${input} w-full max-w-sm`} />
            </label>
            <div className="mt-4 space-y-2">
              {(["scenes", "sheets"] as const).map((k) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} className="accent-ink" />
                  {t(`templates.parts.${k}`)}
                </label>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <button type="submit" disabled={!name.trim() || busy} className={strong}>
                {t("templates.save")}
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (chosen)
                void run(async () => {
                  await onCreate(chosen, name.trim() || t("project.untitled"));
                  ref.current?.close();
                });
            }}
          >
            <p className="mb-4 max-w-[62ch] text-graphite">{t("templates.newIntro")}</p>
            <div role="radiogroup" aria-label={t("templates.newTitle")} className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">{ready.map((x) => card(x, x.hint))}</div>
              {own.length > 0 && (
                <div>
                  <p className="mb-2 text-[12px] font-semibold text-graphite">{t("templates.yours")}</p>
                  <div className="grid gap-2 sm:grid-cols-2">{own.map((x) => card(x, t("templates.holds", { count: items(x.sections), kind: t(`project.kinds.${x.kind}`) })))}</div>
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-desk-deep">
                <FileUp size={14} aria-hidden />
                {t("templates.load")}
              </button>
              {chosen && own.includes(chosen) && (
                <>
                  <button
                    type="button"
                    onClick={() => void run(async () => void (await download(new Blob([await templateFile(chosen)], { type: "application/json" }), fileName(chosen.name, "json"))))}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-desk-deep"
                  >
                    <FileDown size={14} aria-hidden />
                    {t("templates.export")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void run(async () => {
                        await dropTemplate(chosen.id);
                        setOwn(own.filter((x) => x.id !== chosen.id));
                        setPicked(ready[0].id);
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-pencil-red hover:bg-desk-deep"
                  >
                    <Trash2 size={14} aria-hidden />
                    {t("templates.remove")}
                  </button>
                </>
              )}
              <input
                ref={file}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  void run(async () => {
                    const read = await readTemplate(await f.text());
                    if (!read) return setError(t("templates.wrongFile"));
                    await keepTemplate(read);
                    setOwn(await listTemplates());
                    setPicked(read.id);
                  });
                }}
              />
            </div>
            <div className="mt-5 flex gap-2 border-t border-rule pt-4">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("project.newPlaceholder")} aria-label={t("project.newPlaceholder")} className={`${input} min-w-0 flex-1`} />
              <button type="submit" disabled={!chosen || busy} className={strong}>
                {t("project.create")}
              </button>
            </div>
            <p className="mt-1.5 text-[12px] text-graphite">{t("project.where")}</p>
          </form>
        )}
        {error && <p role="alert" className="mt-3 text-pencil-red">{error}</p>}
      </div>
    </dialog>
  );
}

const items = (sections: Section[]) => flattenNodes(sections.flatMap((s) => s.nodes)).length;
