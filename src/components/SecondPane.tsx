import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeftRight, ChevronDown, X } from "lucide-react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import type { BinderNode } from "../data/sample";
import { DocPicker } from "./DocPicker";
import { ReferenceBody } from "./QuickReference";

interface Props {
  node: BinderNode;
  /** The text as the project holds it now: it can change from elsewhere (search and replace, another computer). */
  html: string;
  /** The editor of the main page: this one has the same tools. */
  main: Editor;
  /** Text to write, or something to look at (a PDF, a picture, a video). */
  writable: boolean;
  documents: BinderNode[];
  /** Classes of the sheet for a script. */
  sheet: string;
  bar: (editor: Editor) => ReactNode;
  onChange: (id: string, html: string, editor: Editor) => void;
  onSplit: (id: string, html: string, heading: string) => void;
  onPick: (id: string) => void;
  onSwap: () => void;
  onClose: () => void;
}

/** A second document beside the first: both can be written. The same document is never open in both. */
export function SecondPane(props: Props) {
  const { t } = useTranslation();
  const { node, documents, onPick, onSwap, onClose } = props;
  const icon = "rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink";
  return (
    <section aria-label={t("second.label", { title: node.title })} className="flex min-h-0 min-w-0 flex-col border-l border-rule">
      <header className="flex items-center gap-1 border-b border-rule bg-chrome py-1 pr-2 pl-3">
        <div className="min-w-0 flex-1">
          <DocPicker
            label={t("second.choose")}
            documents={documents}
            onPick={onPick}
            triggerClassName="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-1 text-[13.5px] font-medium hover:bg-desk-deep"
            trigger={
              <>
                <span className="truncate">{node.title}</span>
                <ChevronDown size={13} className="shrink-0 text-graphite" aria-hidden />
              </>
            }
          />
        </div>
        <button type="button" onClick={onSwap} title={t("second.swap")} aria-label={t("second.swap")} className={icon}>
          <ArrowLeftRight size={14} aria-hidden />
        </button>
        <button type="button" onClick={onClose} title={t("second.close")} aria-label={t("second.close")} className={icon}>
          <X size={15} aria-hidden />
        </button>
      </header>
      {props.writable ? <Page key={node.id} {...props} /> : <div className="min-h-0 flex-1 overflow-auto bg-paper">{<ReferenceBody node={node} html="" />}</div>}
    </section>
  );
}

function Page({ node, html, main, sheet, bar, onChange, onSplit }: Props) {
  const { t } = useTranslation();
  const held = useRef(html);
  const now = useRef({ onChange, onSplit });
  now.current = { onChange, onSplit };
  const editor = useEditor({
    // The same extensions as the main page; in a script, a second scene heading splits this scene, not the other.
    extensions: (main.options.extensions ?? []).map((e) =>
      e.name === "screenplay" ? e.configure({ ...e.options, onSplit: (rest: string, heading: string) => now.current.onSplit(node.id, rest, heading) }) : e,
    ),
    content: html,
    editorProps: { ...main.options.editorProps, handleClick: undefined, attributes: { spellcheck: "false", "aria-label": node.title } },
    onUpdate: ({ editor }) => {
      held.current = editor.getHTML();
      now.current.onChange(node.id, held.current, editor);
    },
  });
  useEffect(() => {
    if (!editor || html === held.current) return;
    held.current = html;
    editor.commands.setContent(html, { emitUpdate: false });
  }, [editor, html]);
  if (!editor) return null;
  return (
    <div className="desk-surface min-h-0 flex-1 overflow-y-auto px-6 pb-10">
      {bar(editor)}
      <article className={`manuscript sheet relative mx-auto max-w-[46rem] rounded-[2px] bg-paper px-[clamp(1.25rem,4vw,4rem)] pt-10 pb-24 ${sheet}`}>
        {!sheet && <h2 className="mb-6 font-display text-[26px] leading-tight font-medium">{node.title}</h2>}
        {editor.isEmpty && <p className="pointer-events-none absolute font-book text-[19px] text-graphite/70 italic">{t("editor.emptyScene")}</p>}
        <EditorContent editor={editor} />
      </article>
    </div>
  );
}
