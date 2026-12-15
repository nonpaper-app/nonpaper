import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { readTabs, type TabKind, type TabStop } from "../editor/paragraphFormat";
import { editorPrefs } from "../editor/prefs";
import { CM } from "../editor/tabs";

const STEP = 0.25;
const snap = (n: number) => Math.round(n / STEP) * STEP;
const kinds: TabKind[] = ["left", "center", "right"];

interface Look {
  width: number;
  left: number;
  right: number;
  first: number;
  tabs: TabStop[];
}

/** What the paragraph with the cursor shows on the page, in centimetres. */
function lookOf(editor: Editor, width: number): Look | null {
  const { $from } = editor.state.selection;
  if (!["paragraph", "heading"].includes($from.parent.type.name)) return null;
  const el = editor.view.nodeDOM($from.before());
  if (!(el instanceof HTMLElement)) return null;
  const css = getComputedStyle(el);
  const cm = (v: string) => (parseFloat(v) || 0) / CM;
  return { width: width / CM, left: cm(css.marginLeft), right: cm(css.marginRight), first: cm(css.textIndent), tabs: readTabs($from.parent.attrs.tabs as string | null) };
}

/**
 * The ruler over the text: the paragraph's indents and its tab stops, in centimetres. Drag the markers, or
 * move them with the arrow keys; click the ruler for a new stop, drag a stop away (or Delete) to remove it.
 */
export function Ruler({ editor }: { editor: Editor }) {
  const { t, i18n } = useTranslation();
  const { ruler } = editorPrefs.use();
  const bar = useRef<HTMLDivElement>(null);
  const [look, setLook] = useState<Look | null>(null);
  /** What is being dragged, and where it is now. */
  const [drag, setDrag] = useState<{ what: string; at: number; off?: boolean } | null>(null);
  useEffect(() => {
    if (!ruler) return;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => !editor.isDestroyed && bar.current && setLook(lookOf(editor, bar.current.clientWidth)));
    };
    read();
    editor.on("transaction", read);
    const ro = new ResizeObserver(read);
    if (bar.current) ro.observe(bar.current);
    return () => {
      cancelAnimationFrame(frame);
      editor.off("transaction", read);
      ro.disconnect();
    };
  }, [editor, ruler]);
  if (!ruler) return null;

  const nf = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  const run = () => editor.chain().focus(undefined, { scrollIntoView: false });
  const width = look?.width ?? 0;
  const set = (what: string, at: number) => {
    if (!look) return;
    const x = Math.min(width, Math.max(0, snap(at)));
    if (what === "left") run().setIndents({ indentLeft: Math.min(x, width - look.right - 1) }).run();
    else if (what === "right") run().setIndents({ indentRight: Math.max(0, Math.min(width - x, width - look.left - 1)) }).run();
    else if (what === "first") run().setIndents({ firstLine: x - snap(look.left) }).run();
    else run().setTabStops(look.tabs.map((s, i) => (what === `tab${i}` ? { ...s, at: x } : s))).run();
  };
  const remove = (i: number) => look && run().setTabStops(look.tabs.filter((_, k) => k !== i)).run();
  const turn = (i: number) => look && run().setTabStops(look.tabs.map((s, k) => (k === i ? { ...s, kind: kinds[(kinds.indexOf(s.kind) + 1) % 3] } : s))).run();

  const atOf = (e: PointerEvent) => (e.clientX - bar.current!.getBoundingClientRect().left) / CM;
  const grip = (what: string, at: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      // The selection in the text stays where it is.
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ what, at });
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      if (drag?.what !== what) return;
      const r = bar.current!.getBoundingClientRect();
      setDrag({ what, at: Math.min(width, Math.max(0, snap(atOf(e)))), off: what.startsWith("tab") && (e.clientY > r.bottom + 24 || e.clientY < r.top - 24) });
    },
    onPointerUp: () => {
      if (drag?.what !== what) return;
      if (drag.off) remove(Number(what.slice(3)));
      else if (Math.abs(drag.at - at) > 0.01) set(what, drag.at);
      setDrag(null);
    },
    onKeyDown: (e: KeyboardEvent) => {
      const by = e.key === "ArrowLeft" ? -STEP : e.key === "ArrowRight" ? STEP : 0;
      const tab = what.startsWith("tab") ? Number(what.slice(3)) : -1;
      if (by) set(what, at + by);
      else if (tab >= 0 && (e.key === "Delete" || e.key === "Backspace")) remove(tab);
      else if (tab >= 0 && e.key === "Enter") turn(tab);
      else return;
      e.preventDefault();
      // The editor takes the focus back after a change: the marker keeps it while the keys are in use.
      const el = e.currentTarget as HTMLElement;
      requestAnimationFrame(() => el.isConnected && el.focus());
    },
    role: "slider",
    "aria-valuenow": Math.round(at * 100) / 100,
    "aria-valuemin": 0,
    "aria-valuemax": Math.round(width * 100) / 100,
    "aria-valuetext": t("ruler.cm", { n: nf.format(at) }),
    style: { left: `${(drag?.what === what ? drag.at : at) * CM}px`, ...(drag?.what === what && drag.off && { opacity: 0.3 }) },
  });
  const marker = "absolute -translate-x-1/2 cursor-ew-resize touch-none text-ink focus-visible:outline-2 focus-visible:outline-ink";
  const tri = (d: string) => (
    <svg width="11" height="8" viewBox="0 0 11 8" aria-hidden>
      <path d={d} fill="currentColor" />
    </svg>
  );

  return (
    <div className="sticky top-11 z-10 mb-4 bg-paper select-none" role="group" aria-label={t("ruler.label")}>
      <div
        ref={bar}
        className="relative h-6 border-b border-rule text-[9.5px] text-graphite"
        title={t("ruler.hint")}
        onPointerDown={(e) => {
          e.preventDefault();
          if (look && e.target instanceof Element && !e.target.closest("button")) run().setTabStops([...look.tabs, { at: Math.max(STEP, snap(atOf(e))), kind: "left" }]).run();
        }}
      >
        {Array.from({ length: Math.floor(width) + 1 }, (_, i) => (
          <span key={i} className="pointer-events-none absolute bottom-0 h-1.5 border-l border-rule" style={{ left: `${i * CM}px` }}>
            {i > 0 && <span className="absolute -top-2.5 -translate-x-1/2 tabular-nums">{i}</span>}
          </span>
        ))}
        {look && (
          <>
            <button type="button" aria-label={t("ruler.first")} title={t("ruler.first")} {...grip("first", look.left + look.first)} className={`${marker} top-0`}>
              {tri("M0 0H11L5.5 7Z")}
            </button>
            <button type="button" aria-label={t("ruler.left")} title={t("ruler.left")} {...grip("left", look.left)} className={`${marker} bottom-0`}>
              {tri("M0 8H11L5.5 1Z")}
            </button>
            <button type="button" aria-label={t("ruler.right")} title={t("ruler.right")} {...grip("right", look.width - look.right)} className={`${marker} bottom-0`}>
              {tri("M0 8H11L5.5 1Z")}
            </button>
            {look.tabs.map((s, i) => (
              <button key={`${i}-${s.at}`} type="button" aria-label={t(`ruler.tab.${s.kind}`)} title={t(`ruler.tab.${s.kind}`)} onDoubleClick={() => turn(i)} {...grip(`tab${i}`, s.at)} className={`${marker} bottom-0`}>
                <svg width="11" height="9" viewBox="0 0 11 9" aria-hidden>
                  <path d={s.kind === "left" ? "M5.5 1V8H10" : s.kind === "right" ? "M5.5 1V8H1" : "M5.5 1V8M1 8H10"} fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
