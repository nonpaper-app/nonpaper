import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { Menu } from "./Menu";
import {
  fontIds,
  fontNames,
  keepsTextStyles,
  monospace,
  partOwnPage,
  pageSizes,
  presetIds,
  presetOf,
  withPreset,
  sceneBreaks,
  type EpubLayout,
  type FontId,
  type PrintLayout,
} from "../export/layout";
import type { Replacement } from "../export/source";
import { placeholders, placeholderTag } from "../export/placeholders";
import { isBuiltInSection, sectionLevels, sectionTypesOf, type SectionType } from "../project/sections";

/* ---------- Small controls, compact enough for the side panel ---------- */

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-rule pt-3">
      <legend className="mb-1.5 text-[12.5px] font-semibold text-graphite">{title}</legend>
      <div className="space-y-2">{children}</div>
    </fieldset>
  );
}

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px]" title={hint}>
        {label}
      </span>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </div>
  );
}

function Num({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  unit,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  label: string;
}) {
  const id = useId();
  return (
    <span className="inline-flex items-center rounded-md bg-paper shadow-[0_0_0_1px_var(--color-rule)] focus-within:shadow-[0_0_0_1.5px_var(--color-pencil-blue)]">
      <input
        id={id}
        type="number"
        aria-label={label}
        value={Number(value.toFixed(2))}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = parseFloat(e.target.value.replace(",", "."));
          if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
        }}
        className="w-14 bg-transparent px-1.5 py-0.5 text-right text-[13px] tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      {unit && <span className="pr-1.5 text-[11.5px] text-graphite">{unit}</span>}
    </span>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-3 text-left text-[13px]"
    >
      {label}
      <span className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${on ? "bg-ink" : "bg-rule"}`} aria-hidden>
        <span className={`absolute top-[2px] size-[14px] rounded-full bg-paper transition-[left] ${on ? "left-[16px]" : "left-[2px]"}`} />
      </span>
    </button>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md bg-desk-deep p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded px-2 py-0.5 text-[12.5px] whitespace-nowrap ${value === o.value ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const chip =
  "inline-flex items-center gap-1.5 rounded-md bg-paper px-2 py-0.5 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep aria-expanded:bg-desk-deep";
const menuItem = "flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] hover:bg-desk-deep focus-visible:bg-desk-deep";
const fontFamily: Record<FontId, string> = {
  literata: '"Literata Variable", serif',
  garamond: '"EB Garamond Variable", serif',
  quattro: '"iA Writer Quattro", sans-serif',
  courier: '"Courier Prime", monospace',
};

function FontMenu({ value, onChange, reader }: { value: FontId | "reader"; onChange: (f: FontId | "reader") => void; reader?: boolean }) {
  const { t } = useTranslation();
  const options: (FontId | "reader")[] = reader ? ["reader", ...fontIds] : fontIds;
  const name = (f: FontId | "reader") => (f === "reader" ? t("layout.readerFont") : fontNames[f]);
  return (
    <Menu
      label={t("layout.font")}
      triggerClassName={chip}
      trigger={
        <>
          <span style={{ fontFamily: value === "reader" ? undefined : fontFamily[value] }}>{name(value)}</span>
          <ChevronDown size={12} aria-hidden />
        </>
      }
    >
      {(close) =>
        options.map((f) => (
          <button
            key={f}
            type="button"
            role="menuitemradio"
            aria-checked={value === f}
            onClick={() => {
              onChange(f);
              close();
            }}
            className={menuItem}
          >
            <Check size={13} className={value === f ? "" : "invisible"} aria-hidden />
            <span style={{ fontFamily: f === "reader" ? undefined : fontFamily[f] }} className="text-[14px]">
              {name(f)}
            </span>
          </button>
        ))
      }
    </Menu>
  );
}

function BreakChoice({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t("layout.sceneBreak")} className="flex flex-wrap gap-1">
      {sceneBreaks.map((b) => (
        <button
          key={b || "none"}
          type="button"
          role="radio"
          aria-checked={value === b}
          onClick={() => onChange(b)}
          className={`min-w-9 rounded px-2 py-0.5 text-[13px] ${value === b ? "bg-ink text-paper" : "bg-paper shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep"}`}
        >
          {b || t("layout.blankLine")}
        </button>
      ))}
    </div>
  );
}

/** Who sets the type: the writer's styles in the text, or the layout alone. */
function TypeSource({ styles, onChange, hint }: { styles: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const { t } = useTranslation();
  return (
    <div>
      <p className="mb-1 text-[13px]">{t("layout.look")}</p>
      <Seg
        label={t("layout.look")}
        value={styles ? "text" : "layout"}
        onChange={(v) => onChange(v === "text")}
        options={[
          { value: "text", label: t("layout.lookText") },
          { value: "layout", label: t("layout.lookLayout") },
        ]}
      />
      <p className="mt-1 text-[12px] leading-snug text-graphite">{hint ?? t(styles ? "layout.lookTextHint" : "layout.lookLayoutHint")}</p>
    </div>
  );
}

const pairInput = "w-full min-w-0 rounded-md bg-paper px-1.5 py-0.5 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] focus:outline-none focus:shadow-[0_0_0_1.5px_var(--color-pencil-blue)]";

/** Find and replace on the way out; the project's text is never touched. */
export function ReplacementsEditor({ value, onChange }: { value: Replacement[]; onChange: (r: Replacement[]) => void }) {
  const { t } = useTranslation();
  const set = (i: number, patch: Partial<Replacement>) => onChange(value.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <Group title={t("layout.replacements")}>
      <p className="text-[12px] leading-snug text-graphite">{t("layout.replacementsHint")}</p>
      {value.map((r, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input value={r.find} onChange={(e) => set(i, { find: e.target.value })} aria-label={t("layout.find")} placeholder={t("layout.find")} className={pairInput} />
          <input value={r.replace} onChange={(e) => set(i, { replace: e.target.value })} aria-label={t("layout.replaceWith")} placeholder={t("layout.replaceWith")} className={pairInput} />
          <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} title={t("layout.removeReplacement")} aria-label={t("layout.removeReplacement")} className="shrink-0 rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink">
            <X size={13} aria-hidden />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, { find: "", replace: "" }])} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[13px] hover:bg-desk-deep">
        <Plus size={13} aria-hidden />
        {t("layout.addReplacement")}
      </button>
    </Group>
  );
}

type Auto = "auto" | "yes" | "no";
const toAuto = (v: boolean | undefined): Auto => (v === undefined ? "auto" : v ? "yes" : "no");
const fromAuto = (v: Auto) => (v === "auto" ? undefined : v === "yes");

/** The project's section types: what each is, and how the book sets it where the writer wants something else than the layout. */
export function SectionsEditor({ value, onChange }: { value: SectionType[]; onChange: (s: SectionType[]) => void }) {
  const { t } = useTranslation();
  const types = sectionTypesOf(value);
  const set = (id: string, patch: Partial<SectionType>) => {
    const next = types.map((s) => (s.id === id ? { ...s, ...patch } : s));
    // The three every project has are kept only when the writer chose something for them.
    onChange(next.filter((s) => !isBuiltInSection(s.id) || s.title !== undefined || s.page !== undefined || s.separator !== undefined));
  };
  const choice = (label: string, now: boolean | undefined, change: (v: boolean | undefined) => void) => (
    <Row label={label}>
      <Seg label={label} value={toAuto(now)} onChange={(v) => change(fromAuto(v))} options={(["auto", "yes", "no"] as const).map((v) => ({ value: v, label: t(`sections.${v}`) }))} />
    </Row>
  );
  return (
    <Group title={t("sections.title")}>
      <p className="text-[12px] leading-snug text-graphite">{t("sections.hint")}</p>
      {types.map((s) => {
        const own = !isBuiltInSection(s.id);
        const name = s.name || t(`sections.names.${s.id}`, { defaultValue: t("sections.unnamed") });
        return (
          <details key={s.id} className="rounded-md bg-paper px-2 py-1 shadow-[0_0_0_1px_var(--color-rule)]">
            <summary className="cursor-pointer text-[13px] font-medium">{name}</summary>
            <div className="space-y-2 pt-2 pb-1">
              {own && (
                <>
                  <div className="flex items-center gap-1.5">
                    <input value={s.name ?? ""} onChange={(e) => set(s.id, { name: e.target.value })} aria-label={t("sections.name")} placeholder={t("sections.name")} className={pairInput} />
                    <button type="button" onClick={() => onChange(value.filter((x) => x.id !== s.id))} title={t("sections.remove", { name })} aria-label={t("sections.remove", { name })} className="shrink-0 rounded p-0.5 text-graphite hover:bg-desk-deep hover:text-ink">
                      <X size={13} aria-hidden />
                    </button>
                  </div>
                  <Row label={t("sections.like")}>
                    <Seg label={t("sections.like")} value={s.like} onChange={(like) => set(s.id, { like })} options={sectionLevels.map((l) => ({ value: l, label: t(`sections.names.${l}`) }))} />
                  </Row>
                </>
              )}
              {choice(t("sections.showTitle"), s.title, (title) => set(s.id, { title }))}
              {choice(t("sections.newPage"), s.page, (page) => set(s.id, { page }))}
              <div>
                <p className="mb-1 text-[13px]">{t("sections.separator")}</p>
                <div role="radiogroup" aria-label={t("sections.separator")} className="flex flex-wrap gap-1">
                  {[undefined, ...sceneBreaks].map((b) => (
                    <button
                      key={b ?? "auto"}
                      type="button"
                      role="radio"
                      aria-checked={s.separator === b}
                      onClick={() => set(s.id, { separator: b })}
                      className={`min-w-9 rounded px-2 py-0.5 text-[13px] ${s.separator === b ? "bg-ink text-paper" : "bg-paper shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep"}`}
                    >
                      {b === undefined ? t("sections.auto") : b || t("layout.blankLine")}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </details>
        );
      })}
      <button
        type="button"
        onClick={() => onChange([...value, { id: `section-${Date.now().toString(36)}`, name: t("sections.newName"), like: "scene" }])}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[13px] hover:bg-desk-deep"
      >
        <Plus size={13} aria-hidden />
        {t("sections.add")}
      </button>
    </Group>
  );
}

/** The words that become something else in the book, to copy into the text. */
export function PlaceholdersList() {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <Group title={t("placeholders.title")}>
      <p className="text-[12px] leading-snug text-graphite">{t("placeholders.hint")}</p>
      <details>
        <summary className="cursor-pointer text-[13px]">{t("placeholders.show")}</summary>
        <ul className="mt-1">
          {placeholders.map((p) => (
            <li key={p}>
              <button
                type="button"
                title={t("placeholders.copy")}
                onClick={() => void navigator.clipboard?.writeText(placeholderTag(p)).then(() => setCopied(p), () => setCopied(null))}
                className="flex w-full items-baseline gap-2 rounded-md px-1 py-0.5 text-left hover:bg-desk-deep"
              >
                <code className="shrink-0 font-mono text-[12px]">{placeholderTag(p)}</code>
                <span className="ml-auto text-right text-[12px] text-graphite">{copied === p ? t("placeholders.copied") : t(`placeholders.names.${p.replace(":", "-")}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      </details>
    </Group>
  );
}

/* ---------- Print: PDF and Word ---------- */

/** `missingFonts`: fonts of the computer used in the text, which a PDF cannot carry. */
export function PrintLayoutEditor({ layout, onChange, missingFonts = [] }: { layout: PrintLayout; onChange: (l: PrintLayout) => void; missingFonts?: string[] }) {
  const { t } = useTranslation();
  const preset = presetOf(layout);
  const set = <K extends keyof PrintLayout>(k: K, v: PrintLayout[K]) => onChange({ ...layout, [k]: v });
  const mono = monospace(layout.font);
  const size = pageSizes.find((p) => Math.abs(p.width - layout.page.width) < 0.5 && Math.abs(p.height - layout.page.height) < 0.5);

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-[12.5px] font-semibold text-graphite">{t("layout.model")}</p>
        <Menu
          label={t("layout.model")}
          align="left"
          triggerClassName={`${chip} w-full justify-between py-1`}
          trigger={
            <>
              <span className="font-medium">{preset ? t(`layout.presets.${preset}.name`) : t("layout.custom")}</span>
              <ChevronDown size={13} aria-hidden />
            </>
          }
        >
          {(close) => (
            <div className="w-72">
              {presetIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={preset === id}
                  onClick={() => {
                    // The replacements and the section types are the book's, not the model's: they stay.
                    onChange(withPreset(layout, id));
                    close();
                  }}
                  className={`${menuItem} items-start`}
                >
                  <Check size={13} className={`mt-0.5 ${preset === id ? "" : "invisible"}`} aria-hidden />
                  <span>
                    <span className="block font-medium">{t(`layout.presets.${id}.name`)}</span>
                    <span className="block text-[12px] leading-snug text-graphite">{t(`layout.presets.${id}.rules`)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Menu>
        <p className="mt-1.5 text-[12px] leading-snug text-graphite">
          {preset ? t(`layout.presets.${preset}.rules`) : t("layout.customHint")}
        </p>
      </div>

      <Group title={t("layout.page")}>
        <Row label={t("layout.size")}>
          <Menu
            label={t("layout.size")}
            triggerClassName={chip}
            trigger={
              <>
                {size ? t(`layout.sizes.${size.id}`) : `${layout.page.width} × ${layout.page.height}`}
                <ChevronDown size={12} aria-hidden />
              </>
            }
          >
            {(close) =>
              pageSizes.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={size?.id === p.id}
                  onClick={() => {
                    set("page", { width: p.width, height: p.height });
                    close();
                  }}
                  className={menuItem}
                >
                  <Check size={13} className={size?.id === p.id ? "" : "invisible"} aria-hidden />
                  {t(`layout.sizes.${p.id}`)}
                  <span className="ml-auto pl-3 text-[12px] text-graphite tabular-nums">
                    {p.width} × {p.height}
                  </span>
                </button>
              ))
            }
          </Menu>
        </Row>
        <Row label={t("layout.dimensions")}>
          <Num label={t("layout.width")} value={layout.page.width} min={80} max={400} onChange={(v) => set("page", { ...layout.page, width: v })} />
          <span className="text-graphite">×</span>
          <Num label={t("layout.height")} value={layout.page.height} min={100} max={500} unit="mm" onChange={(v) => set("page", { ...layout.page, height: v })} />
        </Row>
        {!(mono && layout.grid) && (
          <>
            <Row label={t("layout.margins.topBottom")}>
              <Num label={t("layout.margins.top")} value={layout.margins.top} max={80} onChange={(v) => set("margins", { ...layout.margins, top: v })} />
              <Num label={t("layout.margins.bottom")} value={layout.margins.bottom} max={80} unit="mm" onChange={(v) => set("margins", { ...layout.margins, bottom: v })} />
            </Row>
            <Row label={layout.mirror ? t("layout.margins.innerOuter") : t("layout.margins.leftRight")}>
              <Num label={layout.mirror ? t("layout.margins.inner") : t("layout.margins.left")} value={layout.margins.inner} max={80} onChange={(v) => set("margins", { ...layout.margins, inner: v })} />
              <Num label={layout.mirror ? t("layout.margins.outer") : t("layout.margins.right")} value={layout.margins.outer} max={80} unit="mm" onChange={(v) => set("margins", { ...layout.margins, outer: v })} />
            </Row>
          </>
        )}
        <Toggle on={layout.mirror} onChange={(v) => set("mirror", v)} label={t("layout.mirror")} />
      </Group>

      <Group title={t("layout.type")}>
        <Row label={t("layout.font")}>
          <FontMenu value={layout.font} onChange={(f) => set("font", f as FontId)} />
        </Row>
        <Row label={t("layout.sizeLeading")}>
          <Num label={t("layout.bodySize")} value={layout.size} step={0.5} min={6} max={24} onChange={(v) => set("size", v)} />
          <span className="text-graphite">/</span>
          <Num label={t("layout.leading")} value={layout.leading} step={0.5} min={6} max={48} unit="pt" onChange={(v) => set("leading", v)} />
        </Row>
        {mono && (
          <>
            <Toggle on={!!layout.grid} onChange={(v) => set("grid", v ? { chars: 60, lines: 30 } : null)} label={t("layout.grid")} />
            {layout.grid && (
              <Row label={t("layout.gridSize")}>
                <Num label={t("layout.chars")} value={layout.grid.chars} min={20} max={120} onChange={(v) => set("grid", { ...layout.grid!, chars: Math.round(v) })} />
                <span className="text-graphite">×</span>
                <Num label={t("layout.lines")} value={layout.grid.lines} min={10} max={80} unit={t("layout.linesUnit")} onChange={(v) => set("grid", { ...layout.grid!, lines: Math.round(v) })} />
              </Row>
            )}
          </>
        )}
        <TypeSource styles={keepsTextStyles(layout)} onChange={(v) => set("textStyles", v)} />
        {keepsTextStyles(layout) && missingFonts.length > 0 && (
          <p role="note" className="text-[12px] leading-snug text-pencil-red">
            {t("layout.missingFonts", { fonts: missingFonts.join(", "), font: fontNames[layout.font], count: missingFonts.length })}
          </p>
        )}
      </Group>

      <Group title={t("layout.text")}>
        <Seg
          label={t("layout.align")}
          value={layout.align}
          onChange={(v) => set("align", v)}
          options={[
            { value: "left", label: t("layout.alignLeft") },
            { value: "justify", label: t("layout.alignJustify") },
          ]}
        />
        <Toggle on={layout.hyphenate} onChange={(v) => set("hyphenate", v)} label={t("layout.hyphenate")} />
        <Row label={t("layout.indent")} hint={t("layout.indentHint")}>
          <Num label={t("layout.indent")} value={layout.indent} step={0.1} max={6} unit="em" onChange={(v) => set("indent", v)} />
        </Row>
        <Toggle on={layout.flushFirst} onChange={(v) => set("flushFirst", v)} label={t("layout.flushFirst")} />
        <Toggle on={layout.widows} onChange={(v) => set("widows", v)} label={t("layout.widows")} />
      </Group>

      <Group title={t("layout.chapters")}>
        <Seg
          label={t("layout.chapterStart")}
          value={layout.chapter.start}
          onChange={(v) => set("chapter", { ...layout.chapter, start: v })}
          options={(["page", "recto", "continue"] as const).map((v) => ({ value: v, label: t(`layout.starts.${v}`) }))}
        />
        <Row label={t("layout.drop")}>
          <Num label={t("layout.drop")} value={Math.round(layout.chapter.drop * 100)} max={70} unit="%" onChange={(v) => set("chapter", { ...layout.chapter, drop: v / 100 })} />
        </Row>
        <Row label={t("layout.titleSize")}>
          <Num label={t("layout.titleSize")} value={layout.chapter.scale} step={0.1} min={1} max={4} unit="×" onChange={(v) => set("chapter", { ...layout.chapter, scale: v })} />
        </Row>
        <Seg
          label={t("layout.titleAlign")}
          value={layout.chapter.align}
          onChange={(v) => set("chapter", { ...layout.chapter, align: v })}
          options={[
            { value: "center", label: t("layout.center") },
            { value: "left", label: t("layout.alignLeft") },
          ]}
        />
        <Toggle on={layout.chapter.uppercase} onChange={(v) => set("chapter", { ...layout.chapter, uppercase: v })} label={t("layout.uppercase")} />
        <Toggle on={partOwnPage(layout)} onChange={(v) => set("partPage", v)} label={t("layout.partPage")} />
      </Group>

      <Group title={t("layout.sceneBreak")}>
        <BreakChoice value={layout.sceneBreak} onChange={(v) => set("sceneBreak", v)} />
        <Toggle on={!!layout.sceneTitles} onChange={(v) => set("sceneTitles", v)} label={t("layout.sceneTitles")} />
      </Group>

      <Group title={t("layout.pages")}>
        <Row label={t("layout.runningHead")}>
          <Menu
            label={t("layout.runningHead")}
            triggerClassName={chip}
            trigger={
              <>
                {t(`layout.heads.${layout.runningHead}`)}
                <ChevronDown size={12} aria-hidden />
              </>
            }
          >
            {(close) =>
              (["none", "manuscript", "book"] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  role="menuitemradio"
                  aria-checked={layout.runningHead === h}
                  onClick={() => {
                    set("runningHead", h);
                    close();
                  }}
                  className={menuItem}
                >
                  <Check size={13} className={layout.runningHead === h ? "" : "invisible"} aria-hidden />
                  {t(`layout.heads.${h}`)}
                </button>
              ))
            }
          </Menu>
        </Row>
        <Row label={t("layout.pageNumbers")}>
          <Menu
            label={t("layout.pageNumbers")}
            triggerClassName={chip}
            trigger={
              <>
                {t(`layout.numbers.${layout.pageNumbers}`)}
                <ChevronDown size={12} aria-hidden />
              </>
            }
          >
            {(close) =>
              (["none", "top-right", "top-outside", "bottom-center", "bottom-outside"] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="menuitemradio"
                  aria-checked={layout.pageNumbers === n}
                  onClick={() => {
                    set("pageNumbers", n);
                    close();
                  }}
                  className={menuItem}
                >
                  <Check size={13} className={layout.pageNumbers === n ? "" : "invisible"} aria-hidden />
                  {t(`layout.numbers.${n}`)}
                </button>
              ))
            }
          </Menu>
        </Row>
        <Toggle on={layout.titlePage} onChange={(v) => set("titlePage", v)} label={t("layout.titlePage")} />
        <Toggle on={!!layout.toc} onChange={(v) => set("toc", v)} label={t("layout.toc")} />
        <Row label={t("layout.end")}>
          <input
            value={layout.end}
            onChange={(e) => set("end", e.target.value)}
            placeholder={t("layout.endPlaceholder")}
            aria-label={t("layout.end")}
            className="w-24 rounded-md bg-paper px-1.5 py-0.5 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] focus:outline-none focus:shadow-[0_0_0_1.5px_var(--color-pencil-blue)]"
          />
        </Row>
      </Group>
    </div>
  );
}

/* ---------- Ebook ---------- */

export function EpubLayoutEditor({ layout, onChange }: { layout: EpubLayout; onChange: (l: EpubLayout) => void }) {
  const { t } = useTranslation();
  const set = <K extends keyof EpubLayout>(k: K, v: EpubLayout[K]) => onChange({ ...layout, [k]: v });
  return (
    <div className="space-y-3">
      <p className="text-[12px] leading-snug text-graphite">{t("layout.epubIntro")}</p>
      <Group title={t("layout.type")}>
        <Row label={t("layout.font")}>
          <FontMenu value={layout.font} onChange={(f) => set("font", f)} reader />
        </Row>
        <Row label={t("layout.lineHeight")}>
          <Num label={t("layout.lineHeight")} value={layout.lineHeight} step={0.05} min={1} max={2.4} unit="×" onChange={(v) => set("lineHeight", v)} />
        </Row>
        <TypeSource styles={layout.textStyles ?? true} onChange={(v) => set("textStyles", v)} />
      </Group>
      <Group title={t("layout.text")}>
        <Seg
          label={t("layout.align")}
          value={layout.align}
          onChange={(v) => set("align", v)}
          options={[
            { value: "left", label: t("layout.alignLeft") },
            { value: "justify", label: t("layout.alignJustify") },
          ]}
        />
        <Toggle on={layout.hyphenate} onChange={(v) => set("hyphenate", v)} label={t("layout.hyphenate")} />
        <Seg
          label={t("layout.paragraphs")}
          value={layout.paragraphs}
          onChange={(v) => set("paragraphs", v)}
          options={[
            { value: "indent", label: t("layout.paraIndent") },
            { value: "spaced", label: t("layout.paraSpaced") },
          ]}
        />
        {layout.paragraphs === "indent" && <Toggle on={layout.flushFirst} onChange={(v) => set("flushFirst", v)} label={t("layout.flushFirst")} />}
        <Toggle on={layout.dropCap} onChange={(v) => set("dropCap", v)} label={t("layout.dropCap")} />
      </Group>
      <Group title={t("layout.chapters")}>
        <Seg
          label={t("layout.titleAlign")}
          value={layout.chapter.align}
          onChange={(v) => set("chapter", { ...layout.chapter, align: v })}
          options={[
            { value: "center", label: t("layout.center") },
            { value: "left", label: t("layout.alignLeft") },
          ]}
        />
        <Row label={t("layout.titleSize")}>
          <Num label={t("layout.titleSize")} value={layout.chapter.scale} step={0.1} min={1} max={3} unit="×" onChange={(v) => set("chapter", { ...layout.chapter, scale: v })} />
        </Row>
        <Toggle on={layout.chapter.uppercase} onChange={(v) => set("chapter", { ...layout.chapter, uppercase: v })} label={t("layout.uppercase")} />
      </Group>
      <Group title={t("layout.sceneBreak")}>
        <BreakChoice value={layout.sceneBreak} onChange={(v) => set("sceneBreak", v)} />
        <Toggle on={!!layout.sceneTitles} onChange={(v) => set("sceneTitles", v)} label={t("layout.sceneTitles")} />
      </Group>
    </div>
  );
}
