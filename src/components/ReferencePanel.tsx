import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Check, LoaderCircle, Sparkles, Square, X } from "lucide-react";
import { artProviders, makeArt } from "../ai/coverArt";
import { errorKind } from "../ai/research";
import type { AiEvent } from "../ai/log";
import type { Settings } from "../settings";

interface Props {
  settings: Settings;
  onBack: () => void;
  /** The picture the writer keeps, to file in Research with the model that made it. */
  onKeep: (pic: { blob: Blob; by: string; description: string }) => void;
  onLog: (e: Omit<AiEvent, "id" | "at">) => void;
  onSetup: () => void;
}

/**
 * A reference picture for mood, light and place, made by the image model chosen in Settings › Images.
 * It is a proposal: kept, it goes to Research marked as AI-generated, never into the text or a board.
 */
export function ReferencePanel({ settings, onBack, onKeep, onLog, onSetup }: Props) {
  const { t } = useTranslation();
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<{ blob: Blob; url: string; by: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const provider = settings.coverArt.provider;
  const info = artProviders.find((p) => p.id === provider)!;

  const generate = async () => {
    if (!description.trim()) return;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy(true);
    setError(null);
    try {
      const art = await makeArt({
        provider,
        description,
        purpose: "reference",
        key: info.keyOf ? settings.apiKeys[info.keyOf] : undefined,
        model: settings.coverArt.models[provider],
        url: settings.coverArt.localUrl,
        signal: ctl.signal,
      });
      if (proposal) URL.revokeObjectURL(proposal.url);
      setProposal({ blob: art.blob, url: URL.createObjectURL(art.blob), by: art.by });
      onLog({ role: "sketch", by: art.by, about: "research", what: description.slice(0, 80), outcome: "proposed" });
    } catch (e) {
      if (ctl.signal.aborted) return;
      console.warn("[reference]", e);
      const kind = errorKind(e);
      setError((e as Error).message === "missing key" ? "research.noKey" : provider === "local" && kind === "network" ? "cover.localDown" : `research.errors.${kind}`);
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  const decide = (keep: boolean) => {
    if (!proposal) return;
    if (keep) onKeep({ blob: proposal.blob, by: proposal.by, description: description.trim() });
    else URL.revokeObjectURL(proposal.url);
    onLog({ role: "sketch", by: proposal.by, about: "research", what: description.slice(0, 80), outcome: keep ? "kept" : "discarded" });
    setProposal(null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col px-4 py-3">
      <button type="button" onClick={onBack} className="mb-2 inline-flex items-center gap-1 self-start text-[12.5px] text-graphite hover:text-ink">
        <ArrowLeft size={13} aria-hidden />
        {t("zotero.back")}
      </button>
      <h3 className="font-book text-[19px] italic">{t("reference.title")}</h3>
      <p className="mt-1 mb-3 text-[12.5px] text-graphite">
        {t("reference.intro", { provider: t(`cover.providers.${provider}`) })}{" "}
        <button type="button" onClick={onSetup} className="underline underline-offset-2 hover:text-ink">
          {t("zotero.setup")}
        </button>
      </p>
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={3}
        aria-label={t("reference.describe")}
        placeholder={t("reference.placeholder")}
        className="w-full rounded-md border border-rule bg-paper px-2.5 py-1.5 text-[13.5px] focus:border-pencil-blue focus:outline-none"
      />
      <div className="mt-2 flex gap-1.5">
        {busy ? (
          <button type="button" onClick={() => (abort.current?.abort(), setBusy(false))} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep">
            <Square size={12} aria-hidden />
            {t("cover.stop")}
          </button>
        ) : (
          <button type="button" disabled={!description.trim()} onClick={() => void generate()} className="inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-[13px] text-paper disabled:opacity-40">
            <Sparkles size={13} aria-hidden />
            {t("reference.generate")}
          </button>
        )}
        {busy && <LoaderCircle size={16} className="mt-1 animate-spin text-graphite" aria-label={t("cover.generating")} />}
      </div>
      {error && (
        <p className="mt-2 text-[12.5px] text-graphite" role="status">
          {t(error, { url: settings.coverArt.localUrl })}
        </p>
      )}
      {proposal && (
        <figure className="mt-3">
          <img src={proposal.url} alt={description} className="w-full rounded-[3px] shadow-[0_0_0_1px_var(--color-rule)]" />
          <figcaption className="mt-1 text-[12px] text-graphite">{t("reference.madeBy", { model: proposal.by })}</figcaption>
          <div className="mt-2 flex gap-1.5">
            <button type="button" onClick={() => decide(true)} className="inline-flex items-center gap-1 rounded-md bg-ink px-2.5 py-1 text-[13px] text-paper">
              <Check size={13} aria-hidden />
              {t("reference.keep")}
            </button>
            <button type="button" onClick={() => decide(false)} className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep">
              <X size={13} aria-hidden />
              {t("cover.discard")}
            </button>
          </div>
        </figure>
      )}
    </div>
  );
}
