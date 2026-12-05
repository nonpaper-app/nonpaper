import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { elementOf, elements, nodeName, type Element } from "../screenplay/elements";

/** Shows which screenplay element the cursor is in, and lets you change it with a click. */
export function ScreenplayBar({ editor }: { editor: Editor }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<Element | null>(null);

  useEffect(() => {
    const update = () => setCurrent(elementOf(editor.state.selection.$from.parent.type.name));
    update();
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor]);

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
      <p className="text-center text-[12px] text-graphite" title={t("screenplay.splitHint")}>{t("screenplay.keys")}</p>
    </div>
  );
}
