import { useTranslation } from "react-i18next";
import type { BinderNode } from "../data/sample";

/** Research photos and PDFs, opened alongside the rest of the project. */
export function MediaView({ node }: { node: BinderNode }) {
  const { t } = useTranslation();
  const isPdf = node.mime === "application/pdf";
  return (
    <figure className="mx-auto flex h-full max-w-[60rem] flex-col">
      {isPdf ? (
        <object
          data={node.src}
          type="application/pdf"
          aria-label={t("media.pdf")}
          className="min-h-0 w-full flex-1 rounded-[3px] bg-paper shadow-[0_0_0_1px_var(--color-rule)]"
        />
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <img
            src={node.src}
            alt={node.title}
            className="max-h-full max-w-full bg-paper p-3 pb-10 shadow-[0_0_0_1px_var(--color-rule),0_18px_40px_-28px_rgba(31,38,34,0.45)]"
          />
        </div>
      )}
      <figcaption className="mt-3 text-center font-book text-[15px] text-graphite italic">{node.title}</figcaption>
      {node.aiBy && <p className="mt-1 text-center text-[12.5px] text-graphite">{t("reference.caption", { model: node.aiBy })}</p>}
    </figure>
  );
}
