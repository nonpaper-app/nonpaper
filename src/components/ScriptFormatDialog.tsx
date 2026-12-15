import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, ChevronDown, FileDown, FileUp, Plus, Trash2, X } from "lucide-react";
import { download, fileName } from "../export/source";
import { elements as allElements, type Element } from "../screenplay/elements";
import { scriptFormats, type ScriptFormat } from "../screenplay/formats";
import { elementsFor, ownCss, ownFile, readOwn, startOwn, withElements, type OwnElement, type OwnScript } from "../screenplay/own";
import { Menu } from "./Menu";
import { Segmented } from "./SettingsDialog";

interface Props {
  list: OwnScript[];
  /** The one in use, and the project's base format. */
  active?: string;
  base: ScriptFormat;
  onChange: (list: OwnScript[], active?: string) => void;
  onClose: () => void;
}

const input = "min-w-0 rounded-md border border-rule bg-transparent px-2 py-1 text-[13px] focus:border-ink focus:outline-none";
const row = "flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none";

/** The writer's own script formats: what each element is called, how it looks, where Enter goes. A sample shows the result. */
export function ScriptFormatDialog({ list, active, base, onChange, onClose }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [openId, setOpenId] = useState(active ?? list[0]?.id);
  const [wrong, setWrong] = useState(false);
  const own = list.find((x) => x.id === openId);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const baseName = (f: ScriptFormat, e: Element) => t(f === "film" || (f === "comic" && e === "transition") || (f === "monologue" && e === "transition") ? `screenplay.elements.${e}` : `screenplay.formatElements.${f}.${e}`);
  const nameOf = (s: OwnScript, e: Element) => s.elements[e]?.name || baseName(s.base, e);
  const save = (next: OwnScript) => onChange(list.map((x) => (x.id === next.id ? next : x)), active);
  const patch = (e: Element, p: Partial<OwnElement>) => own && save({ ...own, elements: { ...own.elements, [e]: { ...own.elements[e]!, ...p } } });
  const add = (f: ScriptFormat) => {
    const s = startOwn(f, t("ownScript.newName", { base: t(`ownScript.bases.${f}`) }));
    if (s.elements.panel) s.elements.panel.prefix = `${t("screenplay.panel")} #. `;
    onChange([...list, s], s.id);
    setOpenId(s.id);
  };
  const choose = (label: string, value: Element, from: Element[], set: (e: Element) => void, s: OwnScript) => (
    <Menu
      label={label}
      align="left"
      triggerClassName={`${input} inline-flex w-full items-center gap-1`}
      trigger={
        <>
          <span className="flex-1 truncate text-left">{nameOf(s, value)}</span>
          <ChevronDown size={12} className="text-graphite" aria-hidden />
        </>
      }
    >
      {(close) =>
        from.map((e) => (
          <button key={e} type="button" role="menuitemradio" aria-checked={e === value} className={row} onClick={() => (set(e), close())}>
            {nameOf(s, e)}
          </button>
        ))
      }
    </Menu>
  );
  const move = (s: OwnScript, k: number, by: number) => {
    const order = [...s.order];
    [order[k], order[k + by]] = [order[k + by], order[k]];
    save({ ...s, order });
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="own-script-title"
      className="m-auto w-[min(64rem,calc(100vw-2rem))] rounded-xl bg-paper p-0 text-[13.5px] text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_60px_-30px_rgb(0_0_0/0.5)] backdrop:bg-ink/25"
    >
      <div className="max-h-[90vh] overflow-y-auto p-6">
        <div className="mb-4 flex items-start gap-4">
          <div className="flex-1">
            <h2 id="own-script-title" className="text-[20px] font-medium">{t("ownScript.title")}</h2>
            <p className="mt-1 max-w-[70ch] text-graphite">{t("ownScript.intro")}</p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label={t("ownScript.close")} className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink">
            <X size={17} aria-hidden />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-rule pb-4">
          {list.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === openId}
              onClick={() => setOpenId(s.id)}
              className="rounded-md px-2.5 py-1 shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep aria-pressed:bg-ink aria-pressed:text-paper"
            >
              {s.name}
              {s.id === active && <span className="ml-1.5 text-[12px] opacity-70">{t("ownScript.inUse")}</span>}
            </button>
          ))}
          <Menu
            label={t("ownScript.new")}
            align="left"
            triggerClassName="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-desk-deep"
            trigger={
              <>
                <Plus size={14} aria-hidden />
                {t("ownScript.new")}
              </>
            }
          >
            {(close) => (
              <>
                <p className="px-2.5 py-1 text-[12px] font-semibold text-graphite">{t("ownScript.from")}</p>
                {[base, ...scriptFormats.filter((f) => f !== base)].map((f) => (
                  <button key={f} type="button" role="menuitem" className={row} onClick={() => (add(f), close())}>
                    {t(`ownScript.bases.${f}`)}
                  </button>
                ))}
              </>
            )}
          </Menu>
          <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-desk-deep">
            <FileUp size={14} aria-hidden />
            {t("ownScript.load")}
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const read = readOwn(await f.text(), true);
              setWrong(!read);
              if (!read) return;
              onChange([...list, read], read.id);
              setOpenId(read.id);
            }}
          />
        </div>
        {wrong && <p role="alert" className="mt-3 text-pencil-red">{t("ownScript.wrongFile")}</p>}

        {!own && <p className="py-10 text-center text-graphite">{t("ownScript.none")}</p>}
        {own && (
          <>
            <div className="my-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              <label className="flex items-center gap-2">
                <span className="text-graphite">{t("ownScript.name")}</span>
                <input value={own.name} onChange={(e) => save({ ...own, name: e.target.value.slice(0, 60) })} className={`${input} w-56`} />
              </label>
              <Segmented value={own.font} onChange={(font) => save({ ...own, font: font as OwnScript["font"] })} options={[{ value: "courier", label: "Courier Prime" }, { value: "literata", label: "Literata" }]} />
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={!!own.pages} onChange={(e) => save({ ...own, pages: e.target.checked || undefined })} className="accent-ink" />
                {t("ownScript.pages")}
              </label>
              <span className="text-[12.5px] text-graphite">{t("ownScript.basedOn", { base: t(`ownScript.bases.${own.base}`) })}</span>
            </div>

            <ul className="divide-y divide-rule border-y border-rule">
              {own.order.map((e, k) => {
                const x = own.elements[e]!;
                const label = nameOf(own, e);
                const toggle = (key: "upper" | "bold" | "italic" | "underline" | "brackets", show: ReactNode) => (
                  <button type="button" aria-pressed={!!x[key]} title={t(`ownScript.${key}`)} aria-label={`${label}: ${t(`ownScript.${key}`)}`} onClick={() => patch(e, { [key]: !x[key] || undefined })} className="min-w-7 rounded-md px-1.5 py-1 text-graphite hover:bg-desk-deep aria-pressed:bg-ink aria-pressed:text-paper">
                    {show}
                  </button>
                );
                const number = (key: "left" | "right" | "before", max: number) => (
                  <label className="flex items-center gap-1.5 text-[12.5px] text-graphite">
                    {t(`ownScript.${key}`)}
                    <input type="number" min={0} max={max} value={x[key]} onChange={(ev) => patch(e, { [key]: Math.min(max, Math.max(0, Math.round(Number(ev.target.value) || 0))) })} className={`${input} w-14 text-ink tabular-nums`} />
                  </label>
                );
                return (
                  <li key={e} className="py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <input value={x.name ?? ""} onChange={(ev) => patch(e, { name: ev.target.value.slice(0, 40) || undefined })} placeholder={baseName(own.base, e)} aria-label={t("ownScript.elementName", { name: baseName(own.base, e) })} className={`${input} w-40 font-medium`} />
                      <Segmented value={x.align} onChange={(align) => patch(e, { align: align as OwnElement["align"] })} options={(["left", "center", "right"] as const).map((a) => ({ value: a, label: t(`format.aligns.${a}`) }))} />
                      {toggle("upper", "AA")}
                      {toggle("bold", <b>B</b>)}
                      {toggle("italic", <i>I</i>)}
                      {toggle("underline", <u>U</u>)}
                      {toggle("brackets", "( )")}
                      <span className="ml-auto flex items-center">
                        <button type="button" disabled={k === 0} onClick={() => move(own, k, -1)} aria-label={t("lists.up", { name: label })} className="rounded p-1 text-graphite hover:bg-desk-deep disabled:opacity-30">
                          <ArrowUp size={14} aria-hidden />
                        </button>
                        <button type="button" disabled={k === own.order.length - 1} onClick={() => move(own, k, 1)} aria-label={t("lists.down", { name: label })} className="rounded p-1 text-graphite hover:bg-desk-deep disabled:opacity-30">
                          <ArrowDown size={14} aria-hidden />
                        </button>
                        <button type="button" disabled={own.order.length === 1} onClick={() => save(withElements(own, own.order.filter((o) => o !== e)))} aria-label={t("lists.remove", { name: label })} className="rounded p-1 text-graphite hover:bg-desk-deep disabled:opacity-30">
                          <X size={14} aria-hidden />
                        </button>
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                      {number("left", 80 - x.right)}
                      {number("right", 80 - x.left)}
                      {number("before", 6)}
                      <label className="flex items-center gap-1.5 text-[12.5px] text-graphite">
                        {t("ownScript.prefix")}
                        <input value={x.prefix ?? ""} onChange={(ev) => patch(e, { prefix: ev.target.value.slice(0, 40) || undefined })} title={t("ownScript.prefixHint")} className={`${input} w-32 text-ink`} />
                      </label>
                      <span className="flex items-center gap-1.5 text-[12.5px] text-graphite">
                        {t("ownScript.next")}
                        <span className="w-36 text-ink">{choose(`${label}: ${t("ownScript.next")}`, x.next, own.order, (next) => patch(e, { next }), own)}</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {allElements
                .filter((e) => elementsFor(own.base).includes(e) && !own.order.includes(e))
                .map((e) => (
                  <button key={e} type="button" onClick={() => save(withElements(own, [...own.order, e]))} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] hover:bg-desk-deep">
                    <Plus size={13} aria-hidden />
                    {baseName(own.base, e)}
                  </button>
                ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="flex items-center gap-2 text-graphite">
                {t("ownScript.first")}
                <span className="w-40 text-ink">{choose(t("ownScript.first"), own.first, own.order, (first) => save({ ...own, first }), own)}</span>
              </span>
              <span className="flex items-center gap-2 text-graphite">
                {t("ownScript.empty")}
                <span className="w-40 text-ink">{choose(t("ownScript.empty"), own.empty, own.order, (empty) => save({ ...own, empty }), own)}</span>
              </span>
            </div>

            <h3 className="mt-6 mb-2 text-[14px] font-medium">{t("ownScript.sample")}</h3>
            {/* The real page's rules, under another class: the script open behind keeps its own. */}
            <style>{ownCss(own).replaceAll(".script-own", ".script-own-sample")}</style>
            <div className="manuscript screenplay script-own-sample rounded-md bg-paper px-8 py-6 shadow-[inset_0_0_0_1px_var(--color-rule)]">
              <div className="ProseMirror !min-h-0">
                {own.order.map((e) => (
                  <p key={e} data-sp={e} className={`sp-${e}`}>
                    {nameOf(own, e)}
                  </p>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-rule pt-4">
              <button
                type="button"
                disabled={own.id === active}
                onClick={() => onChange(list, own.id)}
                className="rounded-md bg-ink px-3 py-1.5 font-medium text-paper disabled:opacity-40"
              >
                {t(own.id === active ? "ownScript.using" : "ownScript.use")}
              </button>
              <button type="button" onClick={() => void download(new Blob([ownFile(own)], { type: "application/json" }), fileName(own.name, "json"))} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 hover:bg-desk-deep">
                <FileDown size={14} aria-hidden />
                {t("ownScript.save")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const rest = list.filter((x) => x.id !== own.id);
                  onChange(rest, active === own.id ? undefined : active);
                  setOpenId(rest[0]?.id);
                }}
                className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-pencil-red hover:bg-desk-deep"
              >
                <Trash2 size={14} aria-hidden />
                {t("ownScript.remove")}
              </button>
            </div>
            {own.id === active && <p className="mt-2 text-[12.5px] text-graphite">{t("ownScript.removeHint")}</p>}
          </>
        )}
      </div>
    </dialog>
  );
}
