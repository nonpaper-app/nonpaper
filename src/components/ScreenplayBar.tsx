import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { Lock, LockOpen, PenLine, SplitSquareHorizontal } from "lucide-react";
import { elementOf, elements, nodeName, revisionColours, type Element } from "../screenplay/elements";
import { activeRevision, type Production } from "../screenplay/production";

interface Props {
  editor: Editor;
  production?: Production;
  onProduction: (p: Production) => void;
  /** Freezes pages and scene numbers (needs the whole script, so App does it). */
  onLock: () => Promise<void>;
}

/** The colour swatch of each revision, as the pages are printed (WGA order). */
export const revisionSwatch: Record<string, string> = {
  blue: "#9cc3e6",
  pink: "#f3b6c8",
  yellow: "#f4e27a",
  green: "#a8d5a2",
  goldenrod: "#e0b54a",
  buff: "#efdcb5",
  salmon: "#f2a88e",
  cherry: "#d9475f",
};

/**
 * Which screenplay element the cursor is in, to change with a click; the dual-dialogue switch on a cue;
 * and the production draft: a revision in colour, pages and scene numbers locked.
 */
export function ScreenplayBar({ editor, production, onProduction, onLock }: Props) {
  const { t, i18n } = useTranslation();
  const [current, setCurrent] = useState<Element | null>(null);
  const [dual, setDual] = useState(false);
  const [locking, setLocking] = useState(false);

  useEffect(() => {
    const update = () => {
      const node = editor.state.selection.$from.parent;
      setCurrent(elementOf(node.type.name));
      setDual(!!node.attrs.dual);
    };
    update();
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor]);

  const p = production ?? {};
  const active = activeRevision(p);
  const revisions = p.revisions ?? [];
  const next = revisionColours[revisions.length % revisionColours.length];
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { day: "numeric", month: "numeric", year: "2-digit" });
  const chip = "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] text-graphite hover:bg-desk-deep hover:text-ink";

  return (
    <div className="-mx-[clamp(1.5rem,6vw,5rem)] -mt-14 mb-8 flex flex-col items-center gap-1 border-b border-rule px-4 py-2.5">
      <div role="radiogroup" aria-label={t("screenplay.element")} className="flex flex-wrap justify-center rounded-lg bg-desk-deep p-0.5">
        {elements.map((e) => (
          <button
            key={e}
            type="button"
            role="radio"
            aria-checked={current === e}
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={() => editor.chain().focus().setNode(nodeName(e)).run()}
            className={`rounded-md px-2 py-0.5 text-[12.5px] ${
              current === e ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"
            }`}
          >
            {t(`screenplay.elements.${e}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        {current === "character" && (
          <button
            type="button"
            aria-pressed={dual}
            title={t("screenplay.dualHint")}
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={() => editor.chain().focus().updateAttributes(nodeName("character"), { dual: !dual }).run()}
            className={`${chip} aria-pressed:bg-paper aria-pressed:text-ink aria-pressed:shadow-[0_0_0_1px_var(--color-rule)]`}
          >
            <SplitSquareHorizontal size={13} aria-hidden />
            {t("screenplay.dual")}
          </button>
        )}
        {active ? (
          <span className="inline-flex items-center gap-1 text-[12px]">
            <span className="size-2.5 rounded-full" style={{ background: revisionSwatch[active.colour] }} aria-hidden />
            {t("screenplay.revising", { colour: t(`screenplay.colours.${active.colour}`) })}
            <button type="button" className={chip} onClick={() => onProduction({ ...p, revising: false })}>
              {t("screenplay.endRevision")}
            </button>
          </span>
        ) : (
          <button
            type="button"
            className={chip}
            title={t("screenplay.revisionHint")}
            onClick={() => onProduction({ ...p, revising: true, revisions: [...revisions, { colour: next, date: new Date().toISOString().slice(0, 10) }] })}
          >
            <PenLine size={13} aria-hidden />
            <span className="size-2.5 rounded-full" style={{ background: revisionSwatch[next] }} aria-hidden />
            {t("screenplay.startRevision", { colour: t(`screenplay.colours.${next}`) })}
          </button>
        )}
        {p.lock ? (
          <span className="inline-flex items-center gap-1 text-[12px] text-graphite">
            <Lock size={12} aria-hidden />
            {t("screenplay.locked", { date: date(p.lock.date) })}
            <button type="button" className={chip} title={t("screenplay.unlockHint")} onClick={() => onProduction({ ...p, lock: undefined })}>
              <LockOpen size={12} aria-hidden />
              {t("screenplay.unlock")}
            </button>
          </span>
        ) : (
          <button
            type="button"
            className={chip}
            title={t("screenplay.lockHint")}
            disabled={locking}
            onClick={async () => {
              setLocking(true);
              try {
                await onLock();
              } finally {
                setLocking(false);
              }
            }}
          >
            <Lock size={13} aria-hidden />
            {t("screenplay.lock")}
          </button>
        )}
      </div>
      <p className="text-center text-[12px] text-graphite" title={t("screenplay.splitHint")}>{t("screenplay.keys")}</p>
    </div>
  );
}
