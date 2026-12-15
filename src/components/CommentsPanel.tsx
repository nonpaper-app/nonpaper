import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { MessageSquarePlus, Trash2 } from "lucide-react";
import { COMMENT_COLORS, commentsIn, updateComment, type CommentInfo } from "../editor/comments";

/**
 * Comments beside the page: each one with the words it hangs on. Clicking the words goes to them in the
 * text; comments stay in the scene and never reach the book.
 */
export function CommentsPanel({ editor, title }: { editor: Editor; title: string }) {
  const { t } = useTranslation();
  const [list, setList] = useState<CommentInfo[]>(() => commentsIn(editor.state.doc));
  const [active, setActive] = useState<string | null>(null);
  const [selected, setSelected] = useState(!editor.state.selection.empty);
  const cards = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    const sync = () => {
      setList(commentsIn(editor.state.doc));
      setSelected(!editor.state.selection.empty);
      const { $from } = editor.state.selection;
      // At the start of a comment the mark is on the text after the cursor, not before it.
      const here = [...$from.marks(), ...($from.nodeAfter?.marks ?? [])].find((m) => m.type.name === "comment");
      setActive((here?.attrs.id as string | undefined) ?? null);
    };
    sync();
    editor.on("transaction", sync);
    return () => void editor.off("transaction", sync);
  }, [editor]);

  // A comment just made: its box takes the typing, so the words in the text stay as they are.
  const known = useRef(new Set<string>());
  useEffect(() => {
    const at = editor.state.selection.from;
    const born = list.find((c) => !known.current.has(c.id) && !c.text && at >= c.from && at <= c.to);
    known.current = new Set(list.map((c) => c.id));
    if (born) requestAnimationFrame(() => document.getElementById(`comment-${born.id}`)?.focus());
  }, [list, editor]);

  // The comment under the cursor shows in the list, and its words are marked in the text.
  useEffect(() => {
    editor.view.dom.querySelectorAll(".np-comment.is-active").forEach((el) => el.classList.remove("is-active"));
    if (!active) return;
    editor.view.dom.querySelectorAll(`[data-comment="${CSS.escape(active)}"]`).forEach((el) => el.classList.add("is-active"));
    cards.current[active]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active, list, editor]);

  const add = () => {
    const id = `cm-${Date.now().toString(36)}`;
    const color = COMMENT_COLORS[list.length % COMMENT_COLORS.length];
    editor.chain().addComment(id, color).run();
  };
  const goTo = (c: CommentInfo) => {
    editor.chain().focus().setTextSelection({ from: c.from, to: c.to }).scrollIntoView().run();
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-rule p-4">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={add}
          disabled={!selected}
          className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13px] text-paper disabled:opacity-35"
        >
          <MessageSquarePlus size={14} aria-hidden />
          {t("comments.add")}
        </button>
        <p className="mt-2 text-[12px] text-graphite">{t(selected ? "comments.hintSelected" : "comments.hint")}</p>
      </div>
      <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {list.length === 0 && <li className="text-[13.5px] text-graphite">{t("comments.empty", { title })}</li>}
        {list.map((c) => (
          <li
            key={c.id}
            ref={(el) => {
              cards.current[c.id] = el;
            }}
            className={`rounded-md border-l-4 bg-paper p-3 shadow-[0_0_0_1px_var(--color-rule)] ${active === c.id ? "shadow-[0_0_0_1.5px_var(--color-ink)]" : ""}`}
            style={{ borderLeftColor: c.color }}
          >
            <button type="button" onClick={() => goTo(c)} className="line-clamp-2 text-left text-[13px] text-graphite italic hover:text-ink">
              {c.quote}
            </button>
            <label htmlFor={`comment-${c.id}`} className="sr-only">
              {t("comments.text")}
            </label>
            <textarea
              id={`comment-${c.id}`}
              defaultValue={c.text}
              placeholder={t("comments.placeholder")}
              rows={Math.max(2, Math.ceil(c.text.length / 34))}
              onBlur={(e) => e.target.value !== c.text && updateComment(editor, c.id, { text: e.target.value })}
              className="mt-1.5 w-full resize-none bg-transparent text-[14px] leading-snug focus:outline-none"
            />
            <div className="mt-1 flex items-center gap-1.5">
              {COMMENT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={t("comments.color")}
                  aria-pressed={c.color === color}
                  onClick={() => updateComment(editor, c.id, { color })}
                  className="size-3.5 rounded-full aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-1"
                  style={{ background: color }}
                />
              ))}
              <button
                type="button"
                onClick={() => updateComment(editor, c.id, null)}
                className="ml-auto inline-flex items-center gap-1 text-[12px] text-graphite hover:text-pencil-red"
              >
                <Trash2 size={12} aria-hidden />
                {t("comments.remove")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
