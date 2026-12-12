import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { BookMarked, Plus } from "lucide-react";
import { notesOf, setNote } from "../editor/notes";

interface Props {
  editor: Editor;
  /** Changes on every edit: the notes are read again. */
  version: number;
  /** Titles of cited works, by Zotero key. */
  cited: Record<string, string>;
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** The notes of the open text, at the foot of the sheet as on a printed page; each one is written here. */
export function NotesFoot({ editor, version, cited }: Props) {
  const { t } = useTranslation();
  const [, redraw] = useState(0);
  const want = useRef<number | null>(null);
  const notes = notesOf(editor);
  void version;

  useEffect(() => {
    let count = notesOf(editor).length;
    const on = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      const now = notesOf(editor);
      // A note just typed in (⌘⌥F or the button): the cursor goes to its text.
      if (transaction.docChanged && now.length > count) {
        const at = now.findIndex((n) => n.pos === editor.state.selection.from - 1);
        if (at >= 0) want.current = at;
      }
      count = now.length;
      redraw((n) => n + 1);
    };
    editor.on("transaction", on);
    return () => void editor.off("transaction", on);
  }, [editor]);

  // A note just added: put the cursor in it.
  useEffect(() => {
    if (want.current === null) return;
    const el = document.getElementById(`fn-text-${want.current}`) as HTMLTextAreaElement | null;
    want.current = null;
    el?.focus();
  });

  const add = () => void editor.chain().focus().insertContent({ type: "footnote", attrs: { note: "" } }).run();

  return (
    <footer className="notes-foot mt-12" aria-label={t("notes.title")}>
      {notes.length > 0 && (
        <ol className="space-y-1.5 border-t border-rule pt-3">
          {notes.map((n, i) => (
            <li key={n.pos} className="flex items-start gap-2 font-book text-[14px] leading-snug">
              <label htmlFor={`fn-text-${i}`} className="w-5 shrink-0 pt-1 text-right text-[12px] text-graphite tabular-nums">
                {i + 1}
              </label>
              <div className="min-w-0 flex-1">
                <textarea
                  id={`fn-text-${i}`}
                  value={n.note}
                  rows={Math.max(1, Math.ceil(n.note.length / 72))}
                  onChange={(e) => setNote(editor, n.pos, e.target.value.replace(/\n/g, " "))}
                  onKeyDown={(e) => {
                    // Enter and Escape go back to the text, right after the note's number.
                    if (e.key === "Enter" || e.key === "Escape") {
                      e.preventDefault();
                      editor.chain().focus().setTextSelection(n.pos + 1).run();
                    }
                  }}
                  placeholder={t("notes.placeholder")}
                  className="w-full resize-none bg-transparent py-0.5 focus:outline-none"
                />
                {n.cite && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] text-graphite">
                    <BookMarked size={11} aria-hidden />
                    {cited[n.cite] ? t("notes.citing", { title: cited[n.cite] }) : t("notes.citation")}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={add} className="mt-3 inline-flex items-center gap-1 text-[12px] text-graphite hover:text-ink">
        <Plus size={12} aria-hidden />
        {t("notes.add", { keys: isMac ? "⌘⌥F" : "Ctrl+Alt+F" })}
      </button>
    </footer>
  );
}

/** Puts the cursor in the note of a number clicked in the text. */
export function focusNoteOf(target: HTMLElement): boolean {
  const sup = target.closest("sup.fn");
  if (!sup) return false;
  const all = [...(sup.closest(".ProseMirror")?.querySelectorAll("sup.fn") ?? [])];
  const el = document.getElementById(`fn-text-${all.indexOf(sup)}`) as HTMLTextAreaElement | null;
  if (!el) return false;
  requestAnimationFrame(() => el.focus());
  return true;
}
