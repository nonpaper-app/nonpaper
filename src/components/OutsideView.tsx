import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FileSymlink, FolderSearch, SquareArrowOutUpRight } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { isDesktop } from "../desktop/tauriFs";
import { canLinkOutside, openOutside, pickOutside, type OpenResult } from "../media/outside";

/** An item that links to a file outside the project: where it is, and a way to open it. */
export function OutsideView({ node, onChange }: { node: BinderNode; onChange: (patch: Partial<BinderNode>) => void }) {
  const { t } = useTranslation();
  const [said, setSaid] = useState<OpenResult | "failed" | null>(null);
  const file = node.outside!;
  const open = (reveal = false) =>
    openOutside(node.id, file, reveal)
      .then(setSaid)
      .catch((e) => (console.error(e), setSaid("failed")));
  const locate = async () => {
    try {
      const picked = await pickOutside(node.id);
      if (!picked) return;
      onChange({ outside: picked });
      setSaid(null);
    } catch (e) {
      console.error(e);
      setSaid("failed");
    }
  };
  const button = "inline-flex items-center gap-1.5 rounded-md border border-rule px-3 py-1.5 text-[13.5px] hover:border-graphite";
  return (
    <section className="mx-auto mt-[12vh] max-w-xl rounded-lg bg-paper p-7 shadow-[0_0_0_1px_var(--color-rule)]">
      <FileSymlink size={22} className="text-graphite" aria-hidden />
      <h1 className="mt-3 text-[22px] leading-snug font-medium">{node.title}</h1>
      <p className="mt-1 text-[13.5px] break-all text-graphite">{file.path ?? file.name}</p>
      <p className="mt-4 text-[13.5px] text-graphite">{t("outside.explain")}</p>
      {canLinkOutside() ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void open()} className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper">
            <SquareArrowOutUpRight size={14} aria-hidden />
            {t("outside.open")}
          </button>
          {isDesktop() && (
            <button type="button" onClick={() => void open(true)} className={button}>
              <FolderSearch size={14} aria-hidden />
              {t("outside.reveal")}
            </button>
          )}
          <button type="button" onClick={() => void locate()} className={button}>
            {t("outside.locate")}
          </button>
        </div>
      ) : (
        <p className="mt-4 text-[13.5px]">{t("outside.unsupported")}</p>
      )}
      {said && said !== "opened" && (
        <p role="status" className="mt-3 text-[13px] text-graphite">
          {t(`outside.said.${said}`)}
        </p>
      )}
    </section>
  );
}
