import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, Plus, Trash2, Underline, X } from "lucide-react";
import { FontPicker } from "./FontPicker";
import { stylePreview } from "./FormatBar";
import { defaultStyles, isBuiltIn, styleDeclarations, styleFromSelection, type TypeStyle } from "../editor/styles";

interface Props {
  open: boolean;
  styles: TypeStyle[];
  onChange: (styles: TypeStyle[]) => void;
  onClose: () => void;
  /** The style to show first, or a new one made from the selection. */
  focus?: { id: string } | { from: TypeStyle["kind"] };
  editor: Editor | null;
  styleName: (s: TypeStyle) => string;
}

const textColors = ["#000000", "#4a4a4a", "#8a8a8a", "#9b1c1c", "#b45309", "#7c6a00", "#2f6b2f", "#0f6b6b", "#1f3f8a", "#6b2a8a"];
const alignIcon = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify };

/**
 * The project's typographic styles, as in Word or Scrivener: change the built-in ones (body text,
 * headings, quotation) or make new ones; every paragraph using a style follows its changes.
 */
export function StylesDialog({ open, styles, onChange, onClose, focus, editor, styleName }: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [sel, setSel] = useState(styles[0]?.id ?? "body");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Opening on a style, or making a new one from the formatting at the cursor.
  useEffect(() => {
    if (!open || !focus) return;
    if ("id" in focus) setSel(focus.id);
    else add(focus.from, true);
  }, [open, focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const style = styles.find((s) => s.id === sel) ?? styles[0];
  const put = (patch: Partial<TypeStyle>) => {
    const next = { ...style, ...patch };
    for (const k of Object.keys(patch) as (keyof TypeStyle)[]) if (patch[k] === undefined) delete next[k];
    onChange(styles.map((s) => (s.id === style.id ? next : s)));
  };
  function add(kind: TypeStyle["kind"], fromSelection = false) {
    const id = `s${Date.now().toString(36)}`;
    const name = t(kind === "paragraph" ? "styles.newParagraphName" : "styles.newCharacterName");
    const s = fromSelection && editor ? styleFromSelection(editor, id, name, kind) : { id, name, kind };
    onChange([...styles, s]);
    setSel(id);
  }
  const remove = () => {
    const i = styles.findIndex((s) => s.id === style.id);
    onChange(styles.filter((s) => s.id !== style.id));
    setSel(styles[Math.max(0, i - 1)]?.id ?? "body");
  };
  const reset = () => {
    const d = defaultStyles((k) => t(`styles.defaults.${k}`)).find((s) => s.id === style.id);
    if (d) onChange(styles.map((s) => (s.id === style.id ? d : s)));
  };
  const isDefault = defaultStyles(() => "").some((s) => s.id === style?.id);

  const field = (label: string, control: ReactNode, hint?: string) => (
    <div className="grid grid-cols-[9rem_1fr] items-center gap-3 py-1.5">
      <span className="text-[13px] text-graphite">{label}</span>
      <div className="min-w-0">
        {control}
        {hint && <p className="mt-1 text-[12px] text-graphite">{hint}</p>}
      </div>
    </div>
  );
  const num = (value: number | undefined, set: (v: number | undefined) => void, unit: string, step = 1, placeholder?: string) => (
    <span className="inline-flex items-center gap-1.5">
      <input
        type="number"
        step={step}
        min={0}
        value={value ?? ""}
        placeholder={placeholder ?? (style.id === "body" ? t("styles.pageFont") : t("styles.inherit"))}
        onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))}
        className="w-36 rounded-md border border-rule bg-transparent px-2 py-1 text-[13px] tabular-nums focus:border-ink focus:outline-none"
      />
      <span className="text-[12.5px] text-graphite">{unit}</span>
    </span>
  );
  const pressed = "inline-flex size-8 items-center justify-center rounded-md border border-rule text-graphite hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper";
  const seg = (on: boolean) =>
    `rounded-md px-2.5 py-1 text-[12.5px] ${on ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"}`;

  const list = (kind: TypeStyle["kind"]) => (
    <>
      <p className="px-2 pt-3 pb-1 text-[11.5px] font-semibold text-graphite">{t(kind === "paragraph" ? "styles.paragraph" : "styles.character")}</p>
      {styles
        .filter((s) => s.kind === kind)
        .map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={s.id === style?.id}
            onClick={() => setSel(s.id)}
            className="block w-full truncate rounded-md px-2 py-1 text-left hover:bg-desk-deep aria-[current=true]:bg-paper aria-[current=true]:shadow-[0_0_0_1px_var(--color-rule)]"
            style={stylePreview(s)}
          >
            {styleName(s)}
          </button>
        ))}
      <button type="button" onClick={() => add(kind)} className="mt-0.5 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] text-graphite hover:bg-desk-deep hover:text-ink">
        <Plus size={13} aria-hidden />
        {t(kind === "paragraph" ? "styles.newParagraph" : "styles.newCharacter")}
      </button>
    </>
  );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="styles-title"
      className="m-auto h-[min(40rem,92vh)] w-[min(60rem,95vw)] overflow-hidden rounded-xl bg-paper p-0 text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_80px_-30px_rgb(0_0_0/0.6)]"
    >
      {open && style && (
        <div className="grid h-full grid-cols-[15rem_1fr]">
          <nav className="flex flex-col overflow-y-auto border-r border-rule bg-chrome p-3">
            <h2 id="styles-title" className="px-2 pt-1 pb-1 text-[20px] font-medium">
              {t("styles.title")}
            </h2>
            <p className="px-2 text-[12px] text-graphite">{t("styles.intro")}</p>
            {list("paragraph")}
            {list("character")}
          </nav>
          <section className="flex min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b border-rule px-5 py-3">
              <input
                value={style.name || styleName(style)}
                onChange={(e) => put({ name: e.target.value })}
                aria-label={t("styles.name")}
                className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 text-[17px] font-medium hover:bg-desk-deep focus:bg-desk-deep focus:outline-none"
              />
              {isDefault && (
                <button type="button" onClick={reset} className="rounded-md px-2 py-1 text-[12.5px] text-graphite hover:bg-desk-deep hover:text-ink">
                  {t("styles.reset")}
                </button>
              )}
              {!isBuiltIn(style.id) && (
                <button type="button" onClick={remove} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12.5px] text-pencil-red hover:bg-desk-deep">
                  <Trash2 size={13} aria-hidden />
                  {t("styles.delete")}
                </button>
              )}
              <button type="button" onClick={onClose} aria-label={t("styles.close")} className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink">
                <X size={17} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
              {/* The preview: a real paragraph in this style, on the page's paper. */}
              <style>{`.np-style-preview { ${styleDeclarations({ ...(style.id === "body" ? {} : styles.find((s) => s.id === "body")), ...style, kind: "paragraph" }).join("; ")} }`}</style>
              <div className="manuscript mb-4 rounded-md bg-desk px-6 py-5 shadow-[inset_0_0_0_1px_var(--color-rule)]">
                <p className="np-style-preview" style={{ fontFamily: style.font ? undefined : "var(--font-book)", fontSize: style.size ? undefined : "calc(var(--book-size, 19px) * var(--book-scale, 1))" }}>
                  {t("styles.sample")}
                </p>
              </div>
              {field(
                t("styles.font"),
                <FontPicker
                  value={style.font}
                  onChange={(font) => put({ font })}
                  defaultLabel={style.id === "body" ? t("styles.pageFont") : t("styles.inherit")}
                  triggerClassName="inline-flex h-8 w-64 items-center justify-between gap-1 rounded-md border border-rule px-2 text-[13.5px] hover:bg-desk-deep"
                />,
              )}
              {field(t("styles.size"), num(style.size, (size) => put({ size }), "pt", 0.5))}
              {field(
                t("styles.look"),
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" aria-pressed={!!style.bold} aria-label={t("format.bold")} onClick={() => put({ bold: !style.bold })} className={pressed}>
                    <Bold size={15} />
                  </button>
                  <button type="button" aria-pressed={!!style.italic} aria-label={t("format.italic")} onClick={() => put({ italic: !style.italic })} className={pressed}>
                    <Italic size={15} />
                  </button>
                  <button type="button" aria-pressed={!!style.underline} aria-label={t("format.underline")} onClick={() => put({ underline: !style.underline || undefined })} className={pressed}>
                    <Underline size={15} />
                  </button>
                  <span className="ml-2 inline-flex rounded-lg bg-desk-deep p-0.5" role="radiogroup" aria-label={t("styles.caps")}>
                    {([undefined, "upper", "small"] as const).map((c) => (
                      <button key={c ?? "none"} type="button" role="radio" aria-checked={style.caps === c} onClick={() => put({ caps: c })} className={seg(style.caps === c)}>
                        {t(`styles.capsOptions.${c ?? "none"}`)}
                      </button>
                    ))}
                  </span>
                </div>,
              )}
              {field(
                t("styles.color"),
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => put({ color: undefined })} className={seg(!style.color) + " border border-rule"}>
                    {t("format.colorAuto")}
                  </button>
                  {textColors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      aria-pressed={style.color === c}
                      onClick={() => put({ color: c })}
                      className="size-6 rounded-md shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-ink"
                      style={{ background: c }}
                    />
                  ))}
                </div>,
              )}
              {style.kind === "paragraph" && (
                <>
                  <div className="my-2 border-t border-rule" />
                  {field(
                    t("styles.align"),
                    <span className="inline-flex rounded-lg bg-desk-deep p-0.5" role="radiogroup" aria-label={t("styles.align")}>
                      <button type="button" role="radio" aria-checked={!style.align} onClick={() => put({ align: undefined })} className={seg(!style.align)}>
                        {style.id === "body" ? t("styles.pageFont") : t("styles.inherit")}
                      </button>
                      {(["left", "center", "right", "justify"] as const).map((a) => {
                        const Icon = alignIcon[a];
                        return (
                          <button key={a} type="button" role="radio" aria-checked={style.align === a} aria-label={t(`format.aligns.${a}`)} title={t(`format.aligns.${a}`)} onClick={() => put({ align: a })} className={seg(style.align === a)}>
                            <Icon size={14} />
                          </button>
                        );
                      })}
                    </span>,
                  )}
                  {field(t("styles.leading"), num(style.leading, (leading) => put({ leading }), t("styles.lines"), 0.05))}
                  {field(t("styles.spaceBefore"), num(style.spaceBefore, (spaceBefore) => put({ spaceBefore }), "pt"))}
                  {field(t("styles.spaceAfter"), num(style.spaceAfter, (spaceAfter) => put({ spaceAfter }), "pt"))}
                  {field(t("styles.indent"), num(style.indent, (indent) => put({ indent }), "em", 0.1), t("styles.indentHint"))}
                  {field(t("styles.inset"), num(style.inset, (inset) => put({ inset }), "em", 0.1))}
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </dialog>
  );
}
