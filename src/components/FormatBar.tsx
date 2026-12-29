import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { changeCase, type LetterCase } from "../editor/changeCase";
import {
  MessageSquarePlus,
  Omega,
  PencilRuler,
  NotebookPen,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  CaseSensitive,
  Check,
  ChevronDown,
  Ellipsis,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChevronsUpDown,
  ListOrdered,
  Redo2,
  RemoveFormatting,
  SeparatorHorizontal,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Underline,
  Undo2,
} from "lucide-react";
import { Menu } from "./Menu";
import { BULLET_MARKERS, ORDERED_MARKERS, counterText, isOrdered, listMarkerAt, setListMarker, type ListMarker } from "../editor/lists";

/** The bullets as the menu shows them: bigger than in text, where they sit beside letters. */
const SHOWN_GLYPH = { disc: "●", circle: "○", diamond: "◇", square: "■", dash: "—", check: "✓" };

/** The i18n key of a list marker ("1)" is "decimalParen"). */
const markerKey = (m: ListMarker) =>
  ({ "1.": "decimal", "1)": "decimalParen", "A.": "upperAlpha", "a.": "lowerAlpha", "a)": "lowerAlphaParen", "I.": "upperRoman", "i.": "lowerRoman" })[m as string] ?? m;
import { showCombo, useCommands, useKeyHint } from "../commands";
import { editorPrefs } from "../editor/prefs";
import { InsertItems, ToolItems } from "./ToolMenus";
import { FontPicker } from "./FontPicker";
import { applyParagraphStyle, paragraphStyleAt, type TypeStyle } from "../editor/styles";

interface Props {
  editor: Editor;
  styles: TypeStyle[];
  /** The name to show for a style (built-in ones are translated). */
  styleName: (s: TypeStyle) => string;
  /** Opens the styles window, on a style or to make a new one from the selection. */
  onEditStyles: (focus?: { id: string } | { from: TypeStyle["kind"] }) => void;
  /** Hangs a comment on the selection and opens the comments beside the page. */
  onComment: () => void;
  /** Saves the project's styles (the paragraph layout choice changes Body text). */
  onStyles?: (styles: TypeStyle[]) => void;
}

/** A picture file as a data: URL, which the project saves into media/inline/. */
export const fileToDataUrl = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

/** Puts picture files at the cursor (from the bar, a paste or a drop). */
export async function insertImages(editor: Editor, files: Iterable<File>, at?: number) {
  for (const f of files) {
    if (!f.type.startsWith("image/")) continue;
    const src = await fileToDataUrl(f);
    const alt = f.name.replace(/\.[^.]+$/, "");
    const chain = editor.chain().focus();
    (at === undefined ? chain : chain.setTextSelection(at)).setImage({ src, alt }).run();
  }
}

const aligns = ["left", "center", "right", "justify"] as const;
const alignIcon = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify };
const sizes = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
const leadings = ["1", "1.15", "1.5", "2"];
const textColors = ["#000000", "#4a4a4a", "#8a8a8a", "#9b1c1c", "#b45309", "#7c6a00", "#2f6b2f", "#0f6b6b", "#1f3f8a", "#6b2a8a"];
const marker = ["#fff3a3", "#ffd9a8", "#ffc9d6", "#d9c9ff", "#c4e3ff", "#c9f0c4", "#e4e4e4"];

/** The bar's groups the writer can put away, in the order of the bar. */
export const barGroups = ["style", "font", "marks", "color", "paragraph", "lists", "insert", "symbols", "remarks", "extra", "tools", "history"] as const;

/** How a style looks in the menu: its face, weight and colour, at a size that fits a menu. */
export function stylePreview(s: TypeStyle): CSSProperties {
  return {
    fontFamily: s.font ? `"${s.font}", var(--font-book)` : "var(--font-book)",
    fontWeight: s.bold ? 700 : 400,
    fontStyle: s.italic ? "italic" : "normal",
    textDecoration: s.underline ? "underline" : undefined,
    color: s.color,
    textTransform: s.caps === "upper" ? "uppercase" : undefined,
    fontVariantCaps: s.caps === "small" ? "all-small-caps" : undefined,
    fontSize: `${Math.min(22, Math.max(13, ((s.size ?? 12) * 4) / 3))}px`,
  };
}

/** The size at the cursor in points: the words' own size, or what the page shows there. */
function sizeAt(editor: Editor): number | undefined {
  const fs = editor.getAttributes("textStyle").fontSize as string | undefined;
  if (fs) {
    const v = fs.endsWith("px") ? Math.round(parseFloat(fs) * 0.75 * 2) / 2 : parseFloat(fs);
    if (Number.isFinite(v)) return v;
  }
  try {
    const { node } = editor.view.domAtPos(editor.state.selection.from);
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
    if (!el) return undefined;
    const v = Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.75 * 2) / 2;
    return Number.isFinite(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

interface Group {
  id: string;
  /** Higher stays on the bar longer when room runs out. */
  keep: number;
  bar: ReactNode;
  /** The same tools inside the "More" menu, when the group does not fit. */
  more?: (close: () => void) => ReactNode;
}

/**
 * The writer's formatting bar, as in a word processor: styles, font and size, bold and the like,
 * colours, alignment and spacing, lists, links, pictures, tables. One line across the top of the
 * writing area; when the window is narrow, the tools that fit least go into a "More" menu.
 */
export function FormatBar({ editor, styles, styleName, onEditStyles, onComment, onStyles }: Props) {
  useCommands({
    comment: (e) => {
      if ((e && e !== editor) || editor.state.selection.empty) return false;
      onComment();
    },
  });
  const hint = useKeyHint();
  const { hiddenTools } = editorPrefs.use();
  const { t } = useTranslation();
  const [, setTick] = useState(0);
  useEffect(() => {
    const update = () => setTick((n) => n + 1);
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor]);

  const imageInput = useRef<HTMLInputElement>(null);
  const [href, setHref] = useState("");
  const row = useRef<HTMLDivElement>(null);
  const widths = useRef<Record<string, number>>({});
  const [hidden, setHidden] = useState<string[]>([]);

  const ch = () => editor.chain().focus();
  const pStyle = paragraphStyleAt(editor);
  const cStyle = editor.getAttributes("charStyle").id as string | undefined;
  const styleNow = styles.find((s) => s.id === (cStyle ?? pStyle)) ?? styles.find((s) => s.id === "body");
  const align = aligns.find((a) => a !== "left" && editor.isActive({ textAlign: a })) ?? "left";
  const AlignNow = alignIcon[align];
  const size = sizeAt(editor);
  const color = editor.getAttributes("textStyle").color as string | undefined;
  const mark = editor.getAttributes("highlight").color as string | undefined;
  const leading = (editor.getAttributes(editor.isActive("heading") ? "heading" : "paragraph").leading as string | null) ?? null;
  const inTable = editor.isActive("table");

  const btn =
    "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-graphite transition-colors hover:bg-desk-deep hover:text-ink aria-pressed:bg-ink aria-pressed:text-paper disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-ink";
  const menuBtn =
    "inline-flex h-8 shrink-0 items-center justify-center gap-0.5 rounded-md px-1.5 text-graphite transition-colors hover:bg-desk-deep hover:text-ink aria-expanded:bg-desk-deep aria-expanded:text-ink focus-visible:outline-2 focus-visible:outline-ink";
  const item =
    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13.5px] hover:bg-desk-deep aria-checked:font-medium disabled:opacity-40";
  const head = (s: string) => <p className="px-2 pt-2 pb-1 text-[11.5px] font-semibold text-graphite">{s}</p>;
  const toggle = (name: string, label: string, Icon: typeof Bold, run: () => void, keys?: string, on = editor.isActive(name)) => (
    <button
      key={name}
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label + (keys ? hint(keys) : "")}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      className={btn}
    >
      <Icon size={15} aria-hidden />
    </button>
  );
  const moreItem = (label: string, Icon: typeof Bold, run: () => void, on = false) => (
    <button key={label} type="button" role="menuitemcheckbox" aria-checked={on} className={item} onClick={run}>
      <Icon size={14} aria-hidden />
      <span className="flex-1">{label}</span>
      {on && <Check size={13} aria-hidden />}
    </button>
  );
  const swatches = (colors: string[], now: string | undefined, pick: (c: string | undefined) => void, noneLabel: string) => (
    <div className="w-52 p-2">
      <button type="button" onClick={() => pick(undefined)} className={`${item} mb-1`} role="menuitemradio" aria-checked={!now}>
        <span className="size-4 rounded-sm border border-rule" aria-hidden />
        {noneLabel}
      </button>
      <div className="grid grid-cols-5 gap-1.5 px-1">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            role="menuitemradio"
            aria-checked={now?.toLowerCase() === c}
            aria-label={c}
            title={c}
            onClick={() => pick(c)}
            className="size-7 rounded-md shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] aria-checked:outline-2 aria-checked:outline-offset-1 aria-checked:outline-ink"
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );

  const paragraphStyles = styles.filter((s) => s.kind === "paragraph");
  const charStyles = styles.filter((s) => s.kind === "character");
  const styleMenu = (
    <Menu
      label={t("format.style")}
      align="left"
      triggerClassName="inline-flex h-8 w-28 shrink-0 items-center justify-between gap-1 rounded-md pr-1.5 pl-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-desk-deep aria-expanded:bg-desk-deep focus-visible:outline-2 focus-visible:outline-ink"
      trigger={
        <>
          <span className="truncate">{styleNow ? styleName(styleNow) : ""}</span>
          <ChevronDown size={13} className="shrink-0 text-graphite" aria-hidden />
        </>
      }
    >
      {(close) => (
        <div className="max-h-[70vh] w-72 overflow-y-auto py-1">
          {head(t("styles.paragraph"))}
          {paragraphStyles.map((s) => (
            <button
              key={s.id}
              type="button"
              role="menuitemradio"
              aria-checked={!cStyle && pStyle === s.id}
              onClick={() => {
                applyParagraphStyle(editor, s.id);
                close();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-desk-deep"
            >
              <span className="min-w-0 flex-1 truncate" style={stylePreview(s)}>
                {styleName(s)}
              </span>
              {!cStyle && pStyle === s.id && <Check size={14} className="shrink-0" aria-hidden />}
            </button>
          ))}
          {charStyles.length > 0 && head(t("styles.character"))}
          {charStyles.map((s) => (
            <button
              key={s.id}
              type="button"
              role="menuitemcheckbox"
              aria-checked={cStyle === s.id}
              onClick={() => {
                if (cStyle === s.id) ch().unsetCharStyle().run();
                else ch().setCharStyle(s.id).run();
                close();
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-desk-deep"
            >
              <span className="min-w-0 flex-1 truncate" style={stylePreview(s)}>
                {styleName(s)}
              </span>
              {cStyle === s.id && <Check size={14} className="shrink-0" aria-hidden />}
            </button>
          ))}
          <div className="mx-2 my-1 border-t border-rule" />
          <button
            type="button"
            className={item}
            onClick={() => {
              close();
              onEditStyles({ from: "paragraph" });
            }}
          >
            {t("styles.newFromSelection")}
          </button>
          <button
            type="button"
            className={item}
            onClick={() => {
              close();
              onEditStyles(styleNow ? { id: styleNow.id } : undefined);
            }}
          >
            {t("styles.edit")}
          </button>
        </div>
      )}
    </Menu>
  );

  // How the project's paragraphs part: a little space, as in a word processor, or a book indent.
  const body = styles.find((s) => s.id === "body");
  const indented = (body?.indent ?? 0) > 0;
  const setBody = (change: (b: TypeStyle) => TypeStyle) => {
    if (!onStyles) return;
    const next = change(body ?? { id: "body", name: "", kind: "paragraph" });
    onStyles(body ? styles.map((s) => (s.id === "body" ? next : s)) : [next, ...styles]);
  };
  const setParagraphs = (indent: boolean) =>
    setBody(({ indent: _i, spaceAfter: _s, ...rest }) => (indent ? { ...rest, indent: 1.5, spaceAfter: 0 } : rest));
  const sizeMenu = (
    <Menu
      label={t("format.size")}
      align="left"
      triggerClassName="inline-flex h-8 w-14 shrink-0 items-center justify-between gap-0.5 rounded-md pr-1 pl-2 text-[13px] tabular-nums text-ink hover:bg-desk-deep aria-expanded:bg-desk-deep"
      trigger={
        <>
          <span>{size ?? "–"}</span>
          <ChevronDown size={12} className="shrink-0 text-graphite" aria-hidden />
        </>
      }
    >
      {(close) => (
        <div className="w-36 py-1">
          <form
            className="px-1.5 pb-1"
            onSubmit={(e) => {
              e.preventDefault();
              const v = parseFloat(String(new FormData(e.currentTarget).get("size")).replace(",", "."));
              if (v >= 1 && v <= 400) ch().setFontSize(`${v}pt`).run();
              close();
            }}
          >
            <input
              name="size"
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              inputMode="decimal"
              defaultValue={size ?? ""}
              aria-label={t("format.size")}
              className="w-full rounded-md border border-rule bg-transparent px-2 py-1 text-[13px] tabular-nums focus:border-ink focus:outline-none"
            />
          </form>
          <div className="max-h-64 overflow-y-auto">
            {sizes.map((n) => (
              <button
                key={n}
                type="button"
                role="menuitemradio"
                aria-checked={size === n}
                className={`${item} tabular-nums`}
                onClick={() => {
                  ch().setFontSize(`${n}pt`).run();
                  close();
                }}
              >
                {String(n).replace(".", t("format.decimal"))}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`${item} border-t border-rule text-graphite`}
            onClick={() => {
              ch().unsetFontSize().run();
              close();
            }}
          >
            {t("format.sizeFromStyle")}
          </button>
          {onStyles && size !== undefined && body?.size !== size && (
            <button
              type="button"
              className={`${item} text-graphite`}
              onClick={() => {
                // As Word's "Set as default": the project's body text takes this size, new lines and scenes too.
                setBody((b) => ({ ...b, size }));
                close();
              }}
            >
              {t("format.sizeForAll", { size: String(size).replace(".", t("format.decimal")) })}
            </button>
          )}
        </div>
      )}
    </Menu>
  );

  const colorMenu = (
    <Menu
      label={t("format.color")}
      align="left"
      triggerClassName={menuBtn}
      trigger={
        <span className="relative inline-flex flex-col items-center">
          <Baseline size={15} aria-hidden />
          <span className="-mt-0.5 h-[3px] w-4 rounded-full" style={{ background: color ?? "var(--color-ink)" }} aria-hidden />
        </span>
      }
    >
      {(close) =>
        swatches(textColors, color, (c) => {
          (c ? ch().setColor(c) : ch().unsetColor()).run();
          close();
        }, t("format.colorAuto"))
      }
    </Menu>
  );
  const markMenu = (
    <Menu
      label={t("format.highlight")}
      align="left"
      triggerClassName={`${menuBtn} ${editor.isActive("highlight") ? "bg-desk-deep text-ink" : ""}`}
      trigger={
        <span className="relative inline-flex flex-col items-center">
          <Highlighter size={15} aria-hidden />
          <span className="-mt-0.5 h-[3px] w-4 rounded-full" style={{ background: mark ?? (editor.isActive("highlight") ? marker[0] : "transparent") }} aria-hidden />
        </span>
      }
    >
      {(close) =>
        swatches(marker, mark ?? (editor.isActive("highlight") ? marker[0] : undefined), (c) => {
          (c ? ch().setHighlight({ color: c }) : ch().unsetHighlight()).run();
          close();
        }, t("format.highlightNone"))
      }
    </Menu>
  );

  const alignMenu = (
    <Menu
      label={t("format.align")}
      align="left"
      triggerClassName={menuBtn}
      trigger={
        <>
          <AlignNow size={15} aria-hidden />
          <ChevronDown size={11} aria-hidden />
        </>
      }
    >
      {(close) => (
        <div className="w-44 py-1">
          {aligns.map((a) => {
            const Icon = alignIcon[a];
            return (
              <button
                key={a}
                type="button"
                role="menuitemradio"
                aria-checked={align === a}
                className={item}
                onClick={() => {
                  ch().setTextAlign(a).run();
                  close();
                }}
              >
                <Icon size={14} aria-hidden />
                {t(`format.aligns.${a}`)}
              </button>
            );
          })}
        </div>
      )}
    </Menu>
  );
  // Lists: one menu with every marker, each shown as it will look, like Word and Scrivener.
  const listMarker = listMarkerAt(editor);
  const listItems = (close: () => void) => {
    const row = (m: ListMarker | null) => (
      <button
        key={m ?? "none"}
        type="button"
        role="menuitemradio"
        aria-checked={listMarker === m}
        aria-label={m ? t(`format.markers.${markerKey(m)}`) : t("format.markers.none")}
        title={m ? t(`format.markers.${markerKey(m)}`) : undefined}
        className={item}
        onClick={() => {
          setListMarker(editor, m);
          close();
        }}
      >
        <span className="w-4 shrink-0 text-center" aria-hidden>
          {listMarker === m && <Check size={13} />}
        </span>
        {!m ? (
          t("format.markers.none")
        ) : isOrdered(m) ? (
          <span className="flex gap-3 tabular-nums" aria-hidden>
            {[1, 2, 3].map((n) => (
              <span key={n}>{counterText(m, n)}</span>
            ))}
          </span>
        ) : (
          <span className="w-5 text-center text-[12px] leading-none" aria-hidden>
            {SHOWN_GLYPH[m]}
          </span>
        )}
      </button>
    );
    return (
      <>
        {row(null)}
        <div className="my-1 border-t border-rule" />
        {BULLET_MARKERS.map(row)}
        <div className="my-1 border-t border-rule" />
        {ORDERED_MARKERS.map(row)}
      </>
    );
  };
  const ListNow = listMarker && isOrdered(listMarker) ? ListOrdered : List;
  const listMenu = (
    <Menu
      label={t("format.list")}
      align="left"
      triggerClassName={`${menuBtn} ${listMarker ? "!bg-ink !text-paper" : ""}`}
      trigger={
        <>
          <ListNow size={15} aria-hidden />
          <ChevronDown size={11} aria-hidden />
        </>
      }
    >
      {(close) => <div className="max-h-[70vh] w-44 overflow-y-auto py-1">{listItems(close)}</div>}
    </Menu>
  );
  const spacingItems = (close: () => void) => (
    <>
      {onStyles && (
        <>
          {head(t("format.paragraphs"))}
          {([false, true] as const).map((v) => (
            <button
              key={String(v)}
              type="button"
              role="menuitemradio"
              aria-checked={indented === v}
              className={item}
              onClick={() => {
                setParagraphs(v);
                close();
              }}
            >
              <span className="flex-1">{t(v ? "format.paragraphsIndent" : "format.paragraphsSpace")}</span>
              {indented === v && <Check size={13} aria-hidden />}
            </button>
          ))}
        </>
      )}
      {head(t("format.leading"))}
      {leadings.map((l) => (
        <button
          key={l}
          type="button"
          role="menuitemradio"
          aria-checked={leading === l}
          className={`${item} tabular-nums`}
          onClick={() => {
            ch().setLeading(l).run();
            close();
          }}
        >
          {l.replace(".", t("format.decimal"))}
        </button>
      ))}
      <button
        type="button"
        role="menuitemradio"
        aria-checked={!leading}
        className={item}
        onClick={() => {
          ch().unsetLeading().run();
          close();
        }}
      >
        {t("format.sizeFromStyle")}
      </button>
      {head(t("format.spaceAfter"))}
      {(["0", "0.5em", "1em"] as const).map((v) => (
        <button
          key={v}
          type="button"
          className={item}
          onClick={() => {
            ch().setSpaceAfter(v).run();
            close();
          }}
        >
          {t(`format.spaces.${v === "0" ? "none" : v === "0.5em" ? "half" : "line"}`)}
        </button>
      ))}
    </>
  );
  const spacingMenu = (
    <Menu label={t("format.spacing")} align="left" triggerClassName={menuBtn} trigger={<ListChevronsUpDown size={15} aria-hidden />}>
      {(close) => <div className="w-48 py-1">{spacingItems(close)}</div>}
    </Menu>
  );

  const linkMenu = (
    <Menu
      label={t("format.link")}
      align="left"
      triggerClassName={`${menuBtn} ${editor.isActive("link") ? "bg-ink text-paper hover:bg-ink hover:text-paper" : ""}`}
      trigger={<Link2 size={15} aria-hidden />}
    >
      {(close) => (
        <form
          className="w-80 p-2"
          onSubmit={(e) => {
            e.preventDefault();
            const url = href.trim();
            const c = ch().extendMarkRange("link");
            (url ? c.setLink({ href: /^[a-z]+:/i.test(url) ? url : `https://${url}` }) : c.unsetLink()).run();
            close();
          }}
        >
          <label className="block text-[12px] font-semibold text-graphite" htmlFor="format-link">
            {t("format.linkAddress")}
          </label>
          <input
            id="format-link"
            autoFocus
            value={href}
            onFocus={() => setHref(editor.getAttributes("link").href ?? "")}
            onChange={(e) => setHref(e.target.value)}
            placeholder="https://"
            className="mt-1 w-full rounded-md border border-rule bg-transparent px-2 py-1 font-mono text-[12.5px] focus:border-ink focus:outline-none"
          />
          <div className="mt-2 flex justify-end gap-2">
            {editor.isActive("link") && (
              <button
                type="button"
                className="rounded-md px-2 py-1 text-[12.5px] text-graphite hover:bg-desk-deep hover:text-ink"
                onClick={() => {
                  ch().extendMarkRange("link").unsetLink().run();
                  close();
                }}
              >
                {t("format.unlink")}
              </button>
            )}
            <button type="submit" className="rounded-md bg-ink px-2.5 py-1 text-[12.5px] text-paper">
              {t("format.apply")}
            </button>
          </div>
        </form>
      )}
    </Menu>
  );
  const insertTable = () => ch().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  const tableActions = [
    ["rowBefore", () => ch().addRowBefore().run()],
    ["rowAfter", () => ch().addRowAfter().run()],
    ["colBefore", () => ch().addColumnBefore().run()],
    ["colAfter", () => ch().addColumnAfter().run()],
    ["deleteRow", () => ch().deleteRow().run()],
    ["deleteCol", () => ch().deleteColumn().run()],
    ["headerRow", () => ch().toggleHeaderRow().run()],
    ["deleteTable", () => ch().deleteTable().run()],
  ] as const;
  const tableMenu = inTable ? (
    <Menu
      label={t("format.table")}
      align="left"
      triggerClassName={`${menuBtn} bg-ink text-paper hover:bg-ink hover:text-paper`}
      trigger={
        <>
          <Table2 size={15} aria-hidden />
          <ChevronDown size={11} aria-hidden />
        </>
      }
    >
      {(close) => (
        <div className="w-56 py-1">
          {tableActions.map(([name, run]) => (
            <button
              key={name}
              type="button"
              role="menuitem"
              className={`${item} ${name === "deleteTable" ? "text-pencil-red" : ""}`}
              onClick={() => {
                run();
                close();
              }}
            >
              {t(`format.tableActions.${name}`)}
            </button>
          ))}
        </div>
      )}
    </Menu>
  ) : (
    <button type="button" aria-label={t("format.table")} title={t("format.tableHint")} onMouseDown={(e) => e.preventDefault()} onClick={insertTable} className={btn}>
      <Table2 size={15} aria-hidden />
    </button>
  );
  const caseItems = (close: () => void) =>
    (["upper", "lower", "title"] as LetterCase[]).map((c) => (
      <button key={c} type="button" role="menuitem" disabled={editor.state.selection.empty} className={`${item} disabled:opacity-40`} onMouseDown={(e) => e.preventDefault()} onClick={() => (close(), changeCase(editor, c, document.documentElement.lang || "it"))}>
        {t(`format.cases.${c}`)}
      </button>
    ));
  const caseMenu = (
    <Menu label={t("format.case")} align="left" triggerClassName={menuBtn} trigger={<CaseSensitive size={17} aria-hidden />}>
      {(close) => <div className="w-48 py-1">{caseItems(close)}</div>}
    </Menu>
  );
  const clear = () => ch().unsetAllMarks().unsetLeading().unsetSpaceAfter().setTextAlign("left").run();

  const allGroups: Group[] = [
    { id: "style", keep: 100, bar: styleMenu },
    {
      id: "font",
      keep: 90,
      bar: (
        <>
          <FontPicker
            value={editor.getAttributes("textStyle").fontFamily as string | undefined}
            onChange={(f) => (f ? ch().setFontFamily(f.includes(" ") ? `"${f}"` : f) : ch().unsetFontFamily()).run()}
            defaultLabel={t("format.fontFromStyle")}
            triggerClassName="inline-flex h-8 w-28 shrink-0 items-center justify-between gap-1 rounded-md pr-1.5 pl-2 text-[13px] text-ink hover:bg-desk-deep aria-expanded:bg-desk-deep"
          />
          {sizeMenu}
        </>
      ),
    },
    {
      id: "marks",
      keep: 95,
      bar: (
        <>
          {toggle("bold", t("format.bold"), Bold, () => ch().toggleBold().run(), "bold")}
          {toggle("italic", t("format.italic"), Italic, () => ch().toggleItalic().run(), "italic")}
          {toggle("underline", t("format.underline"), Underline, () => ch().toggleUnderline().run(), "underline")}
        </>
      ),
    },
    {
      id: "color",
      keep: 70,
      bar: (
        <>
          {colorMenu}
          {markMenu}
        </>
      ),
      more: (close) => (
        <>
          {head(t("format.color"))}
          {swatches(textColors, color, (c) => {
            (c ? ch().setColor(c) : ch().unsetColor()).run();
            close();
          }, t("format.colorAuto"))}
          {head(t("format.highlight"))}
          {swatches(marker, mark, (c) => {
            (c ? ch().setHighlight({ color: c }) : ch().unsetHighlight()).run();
            close();
          }, t("format.highlightNone"))}
        </>
      ),
    },
    {
      id: "paragraph",
      keep: 75,
      bar: (
        <>
          {alignMenu}
          {spacingMenu}
        </>
      ),
      more: (close) => (
        <>
          {head(t("format.align"))}
          {aligns.map((a) => moreItem(t(`format.aligns.${a}`), alignIcon[a], () => (ch().setTextAlign(a).run(), close()), align === a))}
          {spacingItems(close)}
        </>
      ),
    },
    {
      id: "lists",
      keep: 65,
      bar: listMenu,
      more: (close) => (
        <>
          {head(t("format.list"))}
          {listItems(close)}
        </>
      ),
    },
    {
      id: "insert",
      keep: 50,
      bar: (
        <>
          {linkMenu}
          <button type="button" aria-label={t("format.image")} title={t("format.imageHint")} onMouseDown={(e) => e.preventDefault()} onClick={() => imageInput.current?.click()} className={btn}>
            <ImagePlus size={15} aria-hidden />
          </button>
          {tableMenu}
          <button type="button" aria-label={t("format.break")} title={t("format.breakHint")} onMouseDown={(e) => e.preventDefault()} onClick={() => ch().setHorizontalRule().run()} className={btn}>
            <SeparatorHorizontal size={15} aria-hidden />
          </button>
        </>
      ),
      more: (close) => (
        <>
          {moreItem(t("format.image"), ImagePlus, () => (imageInput.current?.click(), close()))}
          {moreItem(t("format.table"), Table2, () => (insertTable(), close()))}
          {moreItem(t("format.break"), SeparatorHorizontal, () => (ch().setHorizontalRule().run(), close()))}
        </>
      ),
    },
    {
      id: "symbols",
      keep: 45,
      bar: (
        <Menu label={t("tools.insert")} align="right" triggerClassName={menuBtn} trigger={<Omega size={15} aria-hidden />}>
          {(close) => (
            <div className="max-h-[70vh] w-80 overflow-y-auto py-1">
              <InsertItems editor={editor} close={close} />
            </div>
          )}
        </Menu>
      ),
      more: (close) => <InsertItems editor={editor} close={close} />,
    },
    {
      id: "remarks",
      keep: 55,
      bar: (
        <>
          <button
            type="button"
            aria-label={t("comments.add")}
            title={t("comments.add") + hint("comment")}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onComment}
            disabled={editor.state.selection.empty}
            className={btn}
          >
            <MessageSquarePlus size={15} aria-hidden />
          </button>
          {toggle("annotation", t("comments.annotation"), NotebookPen, () => ch().toggleAnnotation().run(), "annotation")}
        </>
      ),
      more: (close) => (
        <>
          {moreItem(t("comments.add"), MessageSquarePlus, () => (onComment(), close()))}
          {moreItem(t("comments.annotation"), NotebookPen, () => (ch().toggleAnnotation().run(), close()), editor.isActive("annotation"))}
        </>
      ),
    },
    {
      id: "extra",
      keep: 30,
      bar: (
        <>
          {toggle("strike", t("format.strike"), Strikethrough, () => ch().toggleStrike().run(), "strike")}
          {toggle("superscript", t("format.superscript"), Superscript, () => ch().toggleSuperscript().run())}
          {toggle("subscript", t("format.subscript"), Subscript, () => ch().toggleSubscript().run())}
          {caseMenu}
          <button type="button" aria-label={t("format.clear")} title={t("format.clear")} onMouseDown={(e) => e.preventDefault()} onClick={clear} className={btn}>
            <RemoveFormatting size={15} aria-hidden />
          </button>
        </>
      ),
      more: (close) => (
        <>
          {moreItem(t("format.strike"), Strikethrough, () => (ch().toggleStrike().run(), close()), editor.isActive("strike"))}
          {moreItem(t("format.superscript"), Superscript, () => (ch().toggleSuperscript().run(), close()), editor.isActive("superscript"))}
          {moreItem(t("format.subscript"), Subscript, () => (ch().toggleSubscript().run(), close()), editor.isActive("subscript"))}
          {head(t("format.case"))}
          {caseItems(close)}
          {moreItem(t("format.clear"), RemoveFormatting, () => (clear(), close()))}
        </>
      ),
    },
    {
      id: "tools",
      keep: 60,
      bar: (
        <Menu label={t("tools.label")} align="right" triggerClassName={menuBtn} trigger={<PencilRuler size={15} aria-hidden />}>
          {(close) => (
            <div className="max-h-[70vh] w-72 overflow-y-auto py-1">
              <ToolItems editor={editor} close={close} />
            </div>
          )}
        </Menu>
      ),
      more: (close) => <ToolItems editor={editor} close={close} />,
    },
    {
      id: "history",
      keep: 40,
      bar: (
        <>
          <button type="button" aria-label={t("format.undo")} title={`${t("format.undo")} (${showCombo("Mod+Z")})`} disabled={!editor.can().undo()} onMouseDown={(e) => e.preventDefault()} onClick={() => ch().undo().run()} className={btn}>
            <Undo2 size={15} aria-hidden />
          </button>
          <button type="button" aria-label={t("format.redo")} title={`${t("format.redo")} (${showCombo("Mod+Shift+Z")})`} disabled={!editor.can().redo()} onMouseDown={(e) => e.preventDefault()} onClick={() => ch().redo().run()} className={btn}>
            <Redo2 size={15} aria-hidden />
          </button>
        </>
      ),
      more: (close) => (
        <>
          {moreItem(t("format.undo"), Undo2, () => (ch().undo().run(), close()))}
          {moreItem(t("format.redo"), Redo2, () => (ch().redo().run(), close()))}
        </>
      ),
    },
  ];

  const groups = allGroups.filter((g) => !hiddenTools.includes(g.id));

  // Which groups fit: measured once each while shown; the most useful stay, the rest go to "More".
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const fit = () => {
      const all = groups.reduce((n, g) => n + (widths.current[g.id] ?? 0), 0);
      let next: string[] = [];
      if (all > el.clientWidth) {
        let room = el.clientWidth - 44;
        for (const g of [...groups].sort((a, b) => b.keep - a.keep)) {
          const w = widths.current[g.id] ?? 0;
          // Tools with no place in the menu (style, marks, colours) always stay; the font gives way last, with the panel open on a small screen.
          if (w <= room || (!g.more && g.id !== "font")) room -= w;
          else next.push(g.id);
        }
      }
      next = next.sort();
      setHidden((h) => (h.join() === next.join() ? h : next));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  });

  const shown = groups.filter((g) => !hidden.includes(g.id));
  const folded = groups.filter((g) => hidden.includes(g.id) && g.more);
  return (
    <div className="format-strip sticky top-0 z-20 -mx-6 mb-10 border-b border-rule bg-paper/95 px-2 backdrop-blur-sm">
      <div ref={row} role="toolbar" aria-label={t("format.bar")} className="flex h-11 items-center justify-[safe_center]">
        {shown.map((g, i) => (
          <div
            key={g.id}
            ref={(el) => {
              // With the 6 pixels of margin before it.
              if (el) widths.current[g.id] = el.offsetWidth + (i ? 6 : 0);
            }}
            className={`flex shrink-0 items-center gap-px ${i ? "ml-1.5 border-l border-rule pl-1.5" : ""}`}
          >
            {g.bar}
          </div>
        ))}
        {folded.length > 0 && (
          <div className="ml-1.5 shrink-0 border-l border-rule pl-1.5">
            <Menu label={t("format.more")} align="right" triggerClassName={menuBtn} trigger={<Ellipsis size={16} aria-hidden />}>
              {(close) => (
                <div className="max-h-[70vh] w-80 overflow-y-auto py-1">
                  {folded.map((g, i) => (
                    <div key={g.id} className={i ? "mt-1 border-t border-rule pt-1" : ""}>
                      {g.more!(close)}
                    </div>
                  ))}
                </div>
              )}
            </Menu>
          </div>
        )}
      </div>
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void insertImages(editor, [...e.target.files]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

