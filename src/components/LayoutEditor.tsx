import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown } from "lucide-react";
import { Menu } from "./Menu";
import {
  fontIds,
  fontNames,
  monospace,
  pageSizes,
  presetIds,
  presetOf,
  presets,
  sceneBreaks,
  type EpubLayout,
  type FontId,
  type PrintLayout,
} from "../export/layout";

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

/* ---------- Print: PDF and Word ---------- */

export function PrintLayoutEditor({ layout, onChange }: { layout: PrintLayout; onChange: (l: PrintLayout) => void }) {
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
                    onChange(structuredClone(presets[id]));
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
      </Group>

      <Group title={t("layout.sceneBreak")}>
        <BreakChoice value={layout.sceneBreak} onChange={(v) => set("sceneBreak", v)} />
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
      </Group>
    </div>
  );
}
