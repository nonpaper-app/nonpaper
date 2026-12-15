import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";
import type { ScrivReportItem } from "../import/scrivener";

export type ScrivReportState = { error: true } | { title: string; report: ScrivReportItem[] };

/** After a Scrivener import: what came across, and plainly what did not. */
export function ScrivenerReport({ state, onClose }: { state: ScrivReportState; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="scriv-title"
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl bg-paper p-0 text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_60px_-30px_rgb(0_0_0/0.5)] backdrop:bg-ink/25"
    >
      <div className="flex items-start gap-3 border-b border-rule px-5 py-4">
        <h2 id="scriv-title" className="flex-1 text-[17px] font-medium">
          {"error" in state ? t("scrivener.notAProject") : t("scrivener.done", { title: state.title })}
        </h2>
        <button type="button" onClick={() => ref.current?.close()} aria-label={t("scrivener.close")} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto px-5 py-4 text-[14px]">
        {"error" in state ? (
          <p>{t("scrivener.notAProjectHint")}</p>
        ) : (
          <>
            <p className="flex items-start gap-2">
              <Check size={16} className="mt-0.5 shrink-0" aria-hidden />
              {t("scrivener.carried")}
            </p>
            {state.report.length > 0 && (
              <>
                <p className="mt-4 font-medium">{t("scrivener.notCarried")}</p>
                <ul className="mt-2 space-y-2">
                  {state.report.map((r) => (
                    <li key={r.kind} className="border-l-2 border-rule pl-3">
                      {t(`scrivener.report.${r.kind}`, { count: r.count, defaultValue: r.kind })}
                      {r.detail && <span className="block text-[12.5px] text-graphite">{r.detail}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="mt-4 text-[12.5px] text-graphite">{t("scrivener.untouched")}</p>
          </>
        )}
      </div>
    </dialog>
  );
}
