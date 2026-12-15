import { useTranslation } from "react-i18next";
import { safeHtml } from "../text/safeHtml";
import { Archive, ArrowLeft } from "lucide-react";

export interface GalleyItem {
  id: string;
  title: string;
  /** 0 for parts and chapters, 1 for scenes. */
  level: number;
  html?: string;
}

/** Proofreading marks are not part of a galley: only the writer's text stays. */
const clean = (html: string) => safeHtml(html.replace(/<span[^>]*data-proof-id[^>]*>([\s\S]*?)<\/span>/g, "$1"));

/**
 * The book as a galley proof: set in a face you never write in, justified, read-only.
 * After the drawer, the writer rereads it as a reader would, with fresh eyes.
 */
export function GalleyView({
  items,
  title,
  author,
  language,
  onClose,
  onOpen,
}: {
  items: GalleyItem[];
  title: string;
  author: string;
  /** The manuscript's language, so the browser hyphenates it: a justified page without hyphens shows rivers. */
  language: string;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="galley h-full overflow-y-auto bg-[#e9e4d8] px-4 py-10">
      <div className="sticky top-0 z-10 mx-auto mb-6 flex max-w-[38rem] items-center gap-3">
        <button type="button" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-md bg-paper/90 px-2.5 py-1 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-paper">
          <ArrowLeft size={14} aria-hidden />
          {t("galley.back")}
        </button>
        <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#6b6355]">
          <Archive size={13} aria-hidden />
          {t("galley.hint")}
        </span>
      </div>
      <article lang={language} className="mx-auto max-w-[38rem] bg-[#fbf8f1] px-[clamp(1.5rem,7vw,4.5rem)] py-16 text-[#222] shadow-[0_1px_3px_rgb(0_0_0/0.12),0_20px_50px_-30px_rgb(0_0_0/0.4)]">
        <header className="mb-16 text-center">
          <h1 className="font-[EB_Garamond_Variable,EB_Garamond,serif] text-[34px] leading-tight">{title}</h1>
          {author && <p className="mt-2 font-[EB_Garamond_Variable,EB_Garamond,serif] text-[18px] italic">{author}</p>}
        </header>
        {items.map((it) =>
          it.level === 0 ? (
            <h2 key={it.id} className="mt-14 mb-6 text-center font-[EB_Garamond_Variable,EB_Garamond,serif] text-[22px] tracking-wide">
              {it.title}
            </h2>
          ) : (
            <section key={it.id} className="galley-scene mb-8">
              <button type="button" onClick={() => onOpen(it.id)} title={t("galley.open")} className="sr-only focus:not-sr-only">
                {it.title}
              </button>
              <div
                className="font-[EB_Garamond_Variable,EB_Garamond,serif] text-[18.5px] leading-[1.55] [hyphens:auto] [text-align:justify] [&_p+p]:indent-[1.5em]"
                dangerouslySetInnerHTML={{ __html: clean(it.html ?? "") }}
              />
              <p aria-hidden className="mt-6 text-center text-[#999]">
                ⁂
              </p>
            </section>
          ),
        )}
      </article>
    </div>
  );
}
