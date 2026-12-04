import { useTranslation } from "react-i18next";
import { Check, Undo2 } from "lucide-react";
import type { ProofSuggestion } from "../data/sample";

export type ProofState = "open" | "accepted" | "kept" | "gone";

interface Props {
  proofs: ProofSuggestion[];
  states: Record<string, ProofState>;
  activeId: string | null;
  onFocus: (id: string) => void;
  onAccept: (p: ProofSuggestion) => void;
  onKeep: (p: ProofSuggestion) => void;
}

export function ProofPanel({ proofs, states, activeId, onFocus, onAccept, onKeep }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith("it") ? "it" : "en";
  const open = proofs.filter((p) => states[p.id] === "open").length;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-rule p-4">
        <p className="text-[13px] text-graphite">{t("proof.intro")}</p>
        <p className="mt-2 text-[13.5px] font-semibold">
          {open > 0 ? t("proof.open", { count: open }) : t("proof.none")}
        </p>
      </div>
      <ul className="flex-1 overflow-y-auto">
        {proofs.map((p) => {
          const state = states[p.id];
          const isOpen = state === "open";
          const active = activeId === p.id;
          return (
            <li
              key={p.id}
              className={`border-b border-rule px-4 py-3 ${active ? "bg-red-wash/60" : ""} ${isOpen ? "" : "opacity-60"}`}
            >
              <button
                type="button"
                onClick={() => isOpen && onFocus(p.id)}
                disabled={!isOpen}
                className="block w-full text-left"
              >
                <span className="text-[12px] font-semibold text-pencil-red">{t(`proof.kinds.${p.kind}`)}</span>
                <span className="mt-1 flex flex-wrap items-baseline gap-x-2 font-book text-[16px]">
                  <s className="decoration-pencil-red decoration-[1.5px] text-graphite">{p.original}</s>
                  <span aria-hidden className="text-graphite">⟶</span>
                  <span>{p.replacement}</span>
                </span>
                <span className="mt-1 block text-[13px] text-graphite">{p.note[lang]}</span>
              </button>
              {isOpen ? (
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onAccept(p)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-[12.5px] font-medium text-paper hover:bg-ink/85"
                  >
                    <Check size={13} aria-hidden />
                    {t("proof.accept")}
                  </button>
                  <button
                    type="button"
                    onClick={() => onKeep(p)}
                    title={t("proof.keepHint")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1 text-[12.5px] hover:border-graphite"
                  >
                    <Undo2 size={13} aria-hidden />
                    {t("proof.keep")}
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-[12.5px] text-graphite">
                  {state === "accepted" ? t("proof.accepted") : state === "kept" ? t("proof.kept") : t("proof.gone")}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
