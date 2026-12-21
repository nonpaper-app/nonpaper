import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, ExternalLink, LoaderCircle, Send } from "lucide-react";
import { Segmented } from "./SettingsDialog";
import { graphemes, manualLinks, MissingSetup, postLimit, postingDefault, readyDestinations, share, type Destination, type Posted } from "../integrations/posting";
import { errorKind } from "../ai/research";
import { openUrl } from "../publish/handoff";
import type { Settings } from "../settings";

interface Props {
  settings: Settings;
  title: string;
  language: string;
  /** Text to start from: the writer's own store description or back-cover text. */
  suggestion: string;
  onSetup: () => void;
}

type ManualTarget = keyof typeof manualLinks;
type Target = Destination | ManualTarget;
const names: Record<Target, string> = { wordpress: "WordPress", ghost: "Ghost", mastodon: "Mastodon", bluesky: "Bluesky", medium: "Medium", substack: "Substack" };

export function ShareSection({ settings, title, language, suggestion, onSetup }: Props) {
  const { t } = useTranslation();
  const posting = { ...postingDefault, ...settings.posting };
  const ready: Target[] = [...readyDestinations(posting, settings.apiKeys), "medium", "substack"];
  const [to, setTo] = useState<Target>(ready[0]);
  const [heading, setHeading] = useState(title);
  const [text, setText] = useState(suggestion);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ to: Destination; posted: Posted } | null>(null);
  const [copied, setCopied] = useState<ManualTarget | null>(null);
  const [error, setError] = useState<{ to: Target; text: string } | null>(null);
  const dest = ready.includes(to) ? to : ready[0];
  const manual = dest === "medium" || dest === "substack";
  const isBlog = dest === "wordpress" || dest === "ghost";
  const limit = manual ? undefined : postLimit[dest];
  const length = dest === "bluesky" ? graphemes(text.trim()) : text.trim().length;
  const tooLong = limit !== undefined && length > limit;

  const go = async () => {
    if (busy) return;
    if (!manual && !isBlog && !confirm) return setConfirm(true);
    setConfirm(false);
    setBusy(true);
    setError(null);
    setCopied(null);
    setResult(null);
    const post = { title: heading.trim() || title, text, language };
    try {
      if (manual) {
        await navigator.clipboard.writeText(post.title + "\n\n" + post.text.trim());
        setCopied(dest);
      } else {
        const posted = await share(dest, post, posting, settings.apiKeys[dest]);
        setResult({ to: dest, posted });
      }
    } catch (e) {
      console.warn("[share]", e);
      const message = manual ? t("share.copyFailed") : e instanceof MissingSetup ? t("share.missing") : t(`research.errors.${errorKind(e)}`);
      setError({ to: dest, text: message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-semibold text-graphite">{t("share.title")}</p>
      <button type="button" onClick={onSetup} className="mb-2 text-[12px] underline underline-offset-2 hover:text-ink">
        {t("share.setup")}
      </button>
      <div className="max-w-[62ch] space-y-2">
        <Segmented value={dest} onChange={(d) => {
          setTo(d);
          setConfirm(false);
          setResult(null);
          setCopied(null);
          setError(null);
        }} options={ready.map((d) => ({ value: d, label: names[d] }))} />
        {(isBlog || manual) && (
          <input
            value={heading}
            disabled={busy}
            onChange={(e) => { setHeading(e.target.value); setCopied(null); }}
            aria-label={t("share.heading")}
            placeholder={t("share.heading")}
            className="w-full rounded-md border border-rule bg-paper px-2.5 py-1 text-[13.5px] focus:border-pencil-blue focus:outline-none"
          />
        )}
        <textarea
          value={text}
          disabled={busy}
          onChange={(e) => { setText(e.target.value); setConfirm(false); setCopied(null); }}
          rows={isBlog || manual ? 8 : 4}
          aria-label={t("share.text")}
          placeholder={t("share.placeholder")}
          className="w-full rounded-md border border-rule bg-paper px-2.5 py-1.5 text-[14px] focus:border-pencil-blue focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || !text.trim() || tooLong}
            onClick={() => void go()}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40"
          >
            {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : manual ? <Copy size={14} aria-hidden /> : <Send size={14} aria-hidden />}
            {manual ? t("share.copy") : isBlog ? t("share.draft", { name: names[dest] }) : confirm ? t("share.confirm", { name: names[dest] }) : t("share.post", { name: names[dest] })}
          </button>
          {manual && (
            <button type="button" onClick={() => void openUrl(manualLinks[dest]).catch(() => setError({ to: dest, text: t("share.openFailed") }))} className="inline-flex items-center gap-1 text-[13px] underline underline-offset-2">
              {t("share.openPlatform", { name: names[dest] })} <ExternalLink size={12} aria-hidden />
            </button>
          )}
          {limit !== undefined && <span className={`text-[12px] ${tooLong ? "text-pencil-red" : "text-graphite"}`}>{t("share.count", { n: length, max: limit })}</span>}
        </div>
        <p className="text-[12px] text-graphite">{t(manual ? `share.${dest}Hint` : isBlog ? "share.blogHint" : "share.socialHint")}</p>
        {manual && copied === dest && <p className="text-[13px]" role="status">{t("share.copied")}</p>}
        {error?.to === dest && <p className="text-[13px] text-pencil-red" role="status">{error.text}</p>}
        {result?.to === dest && (
          <p className="inline-flex items-center gap-1.5 text-[13px]" role="status">
            <Check size={14} aria-hidden />
            {t(result.posted.draft ? "share.drafted" : "share.posted", { name: names[result.to] })}
            {result.posted.url && (
              <button type="button" onClick={() => void openUrl(result.posted.url!).catch(() => setError({ to: dest, text: t("share.openFailed") }))} className="inline-flex items-center gap-1 underline underline-offset-2">
                {t("share.open")}
                <ExternalLink size={12} aria-hidden />
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
