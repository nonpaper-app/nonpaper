import { useTranslation } from "react-i18next";
import { Check, Eye, CheckCheck, Hourglass, LoaderCircle, Newspaper, Repeat2, SpellCheck, SpellCheck2, Undo2, X } from "lucide-react";
import type { ProofSuggestion } from "../data/sample";

export type ProofState = "open" | "accepted" | "kept" | "seen" | "gone";
export type CheckKind = "spelling" | "proof" | "anachronism" | "repetition" | "house";

export interface ChecksState {
  busy: CheckKind | null;
  progress?: { done: number; total: number };
  error?: { kind: CheckKind; message: string };
  /** Shown after a check that found nothing. */
  clean?: CheckKind;
}

interface Props {
  proofs: ProofSuggestion[];
  states: Record<string, ProofState>;
  activeId: string | null;
  onFocus: (id: string) => void;
  onAccept: (p: ProofSuggestion) => void;
  onKeep: (p: ProofSuggestion) => void;
  onSeen: (p: ProofSuggestion) => void;
  checks: ChecksState;
  onRun: (kind: CheckKind) => void;
  onCancel: () => void;
  onSetupAi: () => void;
  /** Accepts every open correction of the house style. */
  onAcceptHouse: () => void;
  onSetupHouse: () => void;
  /** Checks only make sense on a scene with text. */
  canRun: boolean;
}

const checkIcons = { spelling: SpellCheck2, proof: SpellCheck, anachronism: Hourglass, repetition: Repeat2, house: Newspaper } as const;

const kindColor = (p: ProofSuggestion) =>
  p.kind === "anachronism" ? "text-pencil-blue" : p.replacement !== undefined ? "text-pencil-red" : "text-graphite";

export function ProofPanel(props: Props) {
  const { proofs, states, activeId, onFocus, onAccept, onKeep, onSeen, checks } = props;
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith("it") ? "it" : "en";
  const open = proofs.filter((p) => states[p.id] === "open").length;
  const house = proofs.filter((p) => p.kind === "house" && p.replacement !== undefined && (states[p.id] ?? "open") === "open").length;
  const note = (p: ProofSuggestion) => (typeof p.note === "string" ? p.note : p.note[lang]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-rule p-4">
        <p className="text-[13px] text-graphite">{t("proof.intro")}</p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("proof.checks")}>
          {(["spelling", "house", "proof", "anachronism", "repetition"] as const).map((k) => {
            const Icon = checkIcons[k];
            const busy = checks.busy === k;
            return (
              <button
                key={k}
                type="button"
                disabled={!props.canRun || (checks.busy !== null && !busy)}
                onClick={() => (busy ? props.onCancel() : props.onRun(k))}
                title={t(`proof.run.${k}Hint`)}
                className="inline-flex items-center gap-1.5 rounded-md border border-rule bg-paper px-2.5 py-1 text-[12.5px] hover:border-graphite disabled:opacity-40"
              >
                {busy ? <LoaderCircle size={13} className="animate-spin" aria-hidden /> : <Icon size={13} aria-hidden />}
                {busy ? t("proof.run.cancel") : t(`proof.run.${k}`)}
              </button>
            );
          })}
        </div>
        <div aria-live="polite" className="text-[12.5px] text-graphite">
          {checks.busy && checks.busy !== "repetition" && checks.busy !== "spelling" && (
            <p className="mt-2">
              {checks.progress && checks.progress.total > 1
                ? t("proof.run.progress", { done: checks.progress.done + 1, total: checks.progress.total })
                : t("proof.run.reading")}
            </p>
          )}
          {!checks.busy && checks.clean && <p className="mt-2">{t(`proof.run.clean.${checks.clean}`)}</p>}
          {checks.error && (
            <div className="mt-2 rounded-md bg-red-wash/60 p-2 text-ink">
              {checks.error.message === "no-model" ? (
                <>
                  <p>{t("proof.run.noModel")}</p>
                  <button type="button" onClick={props.onSetupAi} className="mt-1 underline underline-offset-2">
                    {t("proof.run.setup")}
                  </button>
                </>
              ) : checks.error.message === "no-house" ? (
                <>
                  <p>{t("proof.run.noHouse")}</p>
                  <button type="button" onClick={props.onSetupHouse} className="mt-1 underline underline-offset-2">
                    {t("proof.run.setupHouse")}
                  </button>
                </>
              ) : checks.error.message === "no-dictionary" ? (
                <p>{t("proof.run.noDictionary")}</p>
              ) : (
                <p>{t("proof.run.error", { error: checks.error.message })}</p>
              )}
            </div>
          )}
        </div>
        <p className="mt-3 text-[13.5px] font-semibold">{open > 0 ? t("proof.open", { count: open }) : t("proof.none")}</p>
        {house > 0 && (
          <button type="button" onClick={props.onAcceptHouse} className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-[12.5px] font-medium text-paper hover:bg-ink/85">
            <CheckCheck size={14} aria-hidden />
            {t("proof.acceptHouse", { count: house })}
          </button>
        )}
      </div>
      <ul className="flex-1 overflow-y-auto">
        {proofs.map((p) => {
          const state = states[p.id] ?? "open";
          const isOpen = state === "open";
          const active = activeId === p.id;
          const correction = p.replacement !== undefined;
          return (
            <li key={p.id} className={`border-b border-rule px-4 py-3 ${active ? "bg-red-wash/60" : ""} ${isOpen ? "" : "opacity-60"}`}>
              <button type="button" onClick={() => isOpen && onFocus(p.id)} disabled={!isOpen} className="block w-full text-left">
                <span className={`text-[12px] font-semibold ${kindColor(p)}`}>
                  {t(`proof.kinds.${p.kind}`)}
                  {p.since ? <span className="font-normal"> ({t("proof.since", { year: p.since })})</span> : null}
                </span>
                {correction ? (
                  <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[16px]">
                    <s className="text-graphite decoration-pencil-red decoration-[1.5px]">{p.original}</s>
                    <span aria-hidden className="text-graphite">⟶</span>
                    <span>{p.replacement || t("proof.remove")}</span>
                  </span>
                ) : (
                  <span className="mt-1 block text-[16px]">«{p.original}»</span>
                )}
                {note(p) && <span className="mt-1 block text-[13px] text-graphite">{note(p)}</span>}
                {p.by && p.by !== "nonpaper" && (
                  <span className="mt-1 block text-[11.5px] text-graphite/80">{t("proof.by", { model: p.by })}</span>
                )}
              </button>
              {isOpen ? (
                <div className="mt-2 flex gap-2">
                  {correction ? (
                    <>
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
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSeen(p)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1 text-[12.5px] hover:border-graphite"
                    >
                      <Eye size={13} aria-hidden />
                      {t("proof.seen")}
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-graphite">
                  {state === "gone" && <X size={12} aria-hidden />}
                  {t(`proof.states.${state}`)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
