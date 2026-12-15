import { useTranslation } from "react-i18next";
import { Minus, Plus } from "lucide-react";
import { changeEditorPrefs, editorPrefs } from "../editor/prefs";
import { FontPicker } from "./FontPicker";
import { barGroups } from "./FormatBar";
import { Segmented } from "./SettingsDialog";

/** The page as this writer likes it, over any of the four appearances, and the tools on the bar. Kept on this computer. */
export function EditorSection() {
  const { t, i18n } = useTranslation();
  const p = editorPrefs.use();
  const size = p.size;
  const round = "rounded-md border border-rule p-1.5 hover:border-graphite disabled:opacity-40";
  const check = (label: string, on: boolean, set: (v: boolean) => void, hint?: string) => (
    <label className="flex items-start gap-2 py-1 text-[13.5px]">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-1 accent-ink" />
      <span>
        {label}
        {hint && <span className="block text-[12.5px] text-graphite">{hint}</span>}
      </span>
    </label>
  );
  const row = "grid grid-cols-[11rem_1fr] items-center gap-3 py-1.5";
  return (
    <>
      <p className="mb-4 max-w-[58ch] text-[13.5px] text-graphite">{t("editorPrefs.intro")}</p>
      <div className={row}>
        <span className="text-[13px] text-graphite">{t("editorPrefs.font")}</span>
        <div>
          <FontPicker
            value={p.font}
            onChange={(font) => changeEditorPrefs({ font })}
            defaultLabel={t("editorPrefs.asAppearance")}
            triggerClassName="inline-flex h-8 w-56 items-center justify-between gap-1 rounded-md border border-rule px-2.5 text-[13.5px] hover:border-graphite"
          />
        </div>
      </div>
      <div className={row}>
        <span className="text-[13px] text-graphite">{t("editorPrefs.size")}</span>
        <div className="flex items-center gap-2 text-[13.5px]">
          <button type="button" className={round} disabled={size !== undefined && size <= 9} aria-label={t("editorPrefs.smaller")} onClick={() => changeEditorPrefs({ size: (size ?? 14) - 0.5 })}>
            <Minus size={13} aria-hidden />
          </button>
          <span className="min-w-28 text-center tabular-nums">{size ? t("editorPrefs.points", { n: new Intl.NumberFormat(i18n.language).format(size) }) : t("editorPrefs.asAppearance")}</span>
          <button type="button" className={round} disabled={size !== undefined && size >= 30} aria-label={t("editorPrefs.bigger")} onClick={() => changeEditorPrefs({ size: (size ?? 14) + 0.5 })}>
            <Plus size={13} aria-hidden />
          </button>
        </div>
      </div>
      <div className={row}>
        <span className="text-[13px] text-graphite">{t("editorPrefs.leading")}</span>
        <div>
          <Segmented
            value={p.leading ? String(p.leading) : "any"}
            onChange={(v) => changeEditorPrefs({ leading: v === "any" ? undefined : Number(v) })}
            options={[{ value: "any", label: t("editorPrefs.asAppearance") }, ...["1.3", "1.5", "1.75", "2"].map((v) => ({ value: v, label: new Intl.NumberFormat(i18n.language).format(Number(v)) }))]}
          />
        </div>
      </div>
      {(p.font || p.size || p.leading) && (
        <button type="button" onClick={() => changeEditorPrefs({ font: undefined, size: undefined, leading: undefined })} className="mt-1 text-[13px] text-graphite underline underline-offset-2 hover:text-ink">
          {t("editorPrefs.reset")}
        </button>
      )}

      <div className="mt-5">
        {check(t("editorPrefs.pages"), p.pages, (pages) => changeEditorPrefs({ pages }), t("editorPrefs.pagesHint"))}
        {check(t("editorPrefs.ruler"), p.ruler, (ruler) => changeEditorPrefs({ ruler }), t("editorPrefs.rulerHint"))}
        {check(t("editorPrefs.completion"), p.completion, (completion) => changeEditorPrefs({ completion }), t("editorPrefs.completionHint"))}
      </div>

      <h3 className="mt-6 text-[14px] font-medium">{t("editorPrefs.bar")}</h3>
      <p className="mb-2 text-[12.5px] text-graphite">{t("editorPrefs.barHint")}</p>
      <div className="grid grid-cols-2 gap-x-4">
        {barGroups.map((id) => (
          <div key={id}>
            {check(t(`editorPrefs.groups.${id}`), !p.hiddenTools.includes(id), (on) =>
              changeEditorPrefs({ hiddenTools: on ? p.hiddenTools.filter((g) => g !== id) : [...p.hiddenTools, id] }),
            )}
          </div>
        ))}
      </div>
      {p.hiddenTools.length > 0 && (
        <button type="button" onClick={() => changeEditorPrefs({ hiddenTools: [] })} className="mt-2 text-[13px] text-graphite underline underline-offset-2 hover:text-ink">
          {t("editorPrefs.barReset")}
        </button>
      )}
    </>
  );
}
