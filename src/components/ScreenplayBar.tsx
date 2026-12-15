import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { Check, ChevronDown, Lock, LockOpen, SlidersHorizontal, MessageSquareText, PenLine, SplitSquareHorizontal, Volume2 } from "lucide-react";
import { elementOf, nodeName, revisionColours, type Element } from "../screenplay/elements";
import { activeRevision, type Production } from "../screenplay/production";
import { flowOf, type OwnScript } from "../screenplay/own";
import { kindKey, scriptKinds, type ScriptFormat, type ScriptKind, type ScriptTone } from "../screenplay/formats";
import { Menu } from "./Menu";

interface Props {
  editor: Editor;
  production?: Production;
  onProduction: (p: Production) => void;
  /** Freezes pages and scene numbers (needs the whole script, so App does it). */
  onLock: () => Promise<void>;
  format: ScriptFormat;
  tone?: ScriptTone;
  onFormat: (k: ScriptKind) => void;
  /** The writer's own formats, the one in use, choosing one and opening their editor. */
  ownList: OwnScript[];
  own?: OwnScript;
  onOwn: (id: string) => void;
  onEditOwn: () => void;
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
 * The kind of script; which screenplay element the cursor is in, to change with a click; the dual-dialogue switch on a cue;
 * caption and sound effect cues in a comic; and, for films, the production draft: a revision in colour,
 * pages and scene numbers locked.
 */
export function ScreenplayBar({ editor, production, onProduction, onLock, format, tone, onFormat, ownList, own, onOwn, onEditOwn }: Props) {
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

  // Each format has its own words for the same elements: an action is a stage direction in a play, a sound on the radio.
  const elementName = (e: Element) => own?.elements[e]?.name ?? t(format === "film" || (e === "transition" && (format === "comic" || format === "monologue")) ? `screenplay.elements.${e}` : `screenplay.formatElements.${format}.${e}`);
  const kind = own ? null : kindKey({ format, tone: tone ?? "dramatic" });
  /** A caption or a sound effect is a cue with a fixed name, then its text. */
  const addCue = (name: string) => {
    const { $from } = editor.state.selection;
    const line = [
      { type: nodeName("character"), content: [{ type: "text", text: name }] },
      { type: nodeName("dialogue") },
    ];
    // On an empty line (not a panel, which may stay empty) the cue takes its place; otherwise it follows.
    const replace = !$from.parent.content.size && ["character", "dialogue", "parenthetical"].includes(elementOf($from.parent.type.name) ?? "");
    const at = replace ? $from.before(1) : $from.after(1);
    editor
      .chain()
      .focus()
      .insertContentAt(replace ? { from: at, to: $from.after(1) } : at, line)
      .setTextSelection(at + name.length + 3)
      .run();
  };

  return (
    <div className="-mx-[clamp(1.5rem,6vw,5rem)] -mt-14 mb-8 flex flex-col items-center gap-1 border-b border-rule px-4 py-2.5">
      {/* The word before each panel's number, drawn by the style sheet. */}
      {format === "comic" && <style>{`.manuscript{--sp-panel:"${t("screenplay.panel")} "}`}</style>}
      <div role="radiogroup" aria-label={t("screenplay.element")} className="flex flex-wrap justify-center rounded-lg bg-desk-deep p-0.5">
        {flowOf(format, own).elements.map((e) => (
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
            {elementName(e)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <Menu
          label={t("screenplay.format")}
          align="left"
          triggerClassName={chip}
          trigger={
            <>
              {own ? own.name : t(`screenplay.kindsOf.${kind}.name`)}
              <ChevronDown size={12} aria-hidden />
            </>
          }
        >
          {(close) => (
            <>
            {scriptKinds.map((k) => (
              <button
                key={kindKey(k)}
                type="button"
                role="menuitemradio"
                aria-checked={kindKey(k) === kind}
                onClick={() => {
                  onFormat(k);
                  close();
                }}
                className="flex w-60 items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none"
              >
                <span className="flex-1">{t(`screenplay.kindsOf.${kindKey(k)}.name`)}</span>
                {kindKey(k) === kind && <Check size={13} aria-hidden />}
              </button>
            ))}
            <div className="mt-1 border-t border-rule pt-1">
              {ownList.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={s.id === own?.id}
                  onClick={() => {
                    onOwn(s.id);
                    close();
                  }}
                  className="flex w-60 items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none"
                >
                  <span className="flex-1 truncate">{s.name}</span>
                  {s.id === own?.id && <Check size={13} aria-hidden />}
                </button>
              ))}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  close();
                  onEditOwn();
                }}
                className="flex w-60 items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none"
              >
                <SlidersHorizontal size={13} aria-hidden />
                {t("ownScript.manage")}
              </button>
            </div>
            </>
          )}
        </Menu>
        {format === "comic" && (
          <>
            <button type="button" className={chip} onMouseDown={(ev) => ev.preventDefault()} onClick={() => addCue(t("screenplay.captionCue"))}>
              <MessageSquareText size={13} aria-hidden />
              {t("screenplay.addCaption")}
            </button>
            <button type="button" className={chip} onMouseDown={(ev) => ev.preventDefault()} onClick={() => addCue(t("screenplay.effectCue"))}>
              <Volume2 size={13} aria-hidden />
              {t("screenplay.addEffect")}
            </button>
          </>
        )}
        {format === "film" && !own && current === "character" && (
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
        {format !== "film" || own ? null : active ? (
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
        {format !== "film" || own ? null : p.lock ? (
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
      <p className="text-center text-[12px] text-graphite" title={t("screenplay.splitHint")}>{t(own ? "ownScript.keys" : format === "film" ? "screenplay.keys" : `screenplay.formatKeys.${format}`)}</p>
    </div>
  );
}
