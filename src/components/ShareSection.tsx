import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ExternalLink, LoaderCircle, Send } from "lucide-react";
import { Segmented } from "./SettingsDialog";
import { graphemes, MissingSetup, postLimit, postingDefault, readyDestinations, share, type Destination, type Posted } from "../integrations/posting";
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

const names: Record<Destination, string> = { wordpress: "WordPress", ghost: "Ghost", mastodon: "Mastodon", bluesky: "Bluesky" };

/** Share an excerpt or an announcement, written by the writer, on their blog (as a draft) or social account. */
export function ShareSection({ settings, title, language, suggestion, onSetup }: Props) {
  const { t } = useTranslation();
  const posting = settings.posting ?? postingDefault;
  const ready = readyDestinations(posting, settings.apiKeys);
  const [to, setTo] = useState<Destination | null>(ready[0] ?? null);
  const [heading, setHeading] = useState(title);
  const [text, setText] = useState(suggestion);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ to: Destination; posted: Posted } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dest = to && ready.includes(to) ? to : ready[0] ?? null;
  const limit = dest ? postLimit[dest] : undefined;
  const length = dest === "bluesky" ? graphemes(text.trim()) : text.trim().length;
  const tooLong = limit !== undefined && length > limit;
  const isBlog = dest === "wordpress" || dest === "ghost";

  const go = async () => {
    if (!dest) return;
    // Social posts go out at once: a second click confirms.
    if (!isBlog && !confirm) return setConfirm(true);
    setConfirm(false);
    setBusy(true);
    setError(null);
    try {
      const posted = await share(dest, { title: heading.trim() || title, text, language }, posting, settings.apiKeys[dest]);
      setResult({ to: dest, posted });
    } catch (e) {
      console.warn("[share]", e);
      setError(e instanceof MissingSetup ? t("share.missing") : t(`research.errors.${errorKind(e)}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-semibold text-graphite">{t("share.title")}</p>
      {!dest ? (
        <p className="max-w-[62ch] text-[13px] text-graphite">
          {t("share.none")}{" "}
          <button type="button" onClick={onSetup} className="underline underline-offset-2 hover:text-ink">
            {t("share.setup")}
          </button>
        </p>
      ) : (
        <div className="max-w-[62ch] space-y-2">
          <Segmented value={dest} onChange={(d) => (setTo(d), setConfirm(false), setResult(null))} options={ready.map((d) => ({ value: d, label: names[d] }))} />
          {isBlog && (
            <input
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              aria-label={t("share.heading")}
              placeholder={t("share.heading")}
              className="w-full rounded-md border border-rule bg-paper px-2.5 py-1 text-[13.5px] focus:border-pencil-blue focus:outline-none"
            />
          )}
          <textarea
            value={text}
            onChange={(e) => (setText(e.target.value), setConfirm(false))}
            rows={isBlog ? 8 : 4}
            aria-label={t("share.text")}
            placeholder={t("share.placeholder")}
            className="w-full rounded-md border border-rule bg-paper px-2.5 py-1.5 font-book text-[14px] focus:border-pencil-blue focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !text.trim() || tooLong}
              onClick={() => void go()}
              className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40"
            >
              {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Send size={14} aria-hidden />}
              {isBlog ? t("share.draft", { name: names[dest] }) : confirm ? t("share.confirm", { name: names[dest] }) : t("share.post", { name: names[dest] })}
            </button>
            {limit !== undefined && <span className={`text-[12px] ${tooLong ? "text-pencil-red" : "text-graphite"}`}>{t("share.count", { n: length, max: limit })}</span>}
          </div>
          <p className="text-[12px] text-graphite">{t(isBlog ? "share.blogHint" : "share.socialHint")}</p>
          {error && <p className="text-[13px] text-pencil-red" role="status">{error}</p>}
          {result && (
            <p className="inline-flex items-center gap-1.5 text-[13px]" role="status">
              <Check size={14} aria-hidden />
              {t(result.posted.draft ? "share.drafted" : "share.posted", { name: names[result.to] })}
              {result.posted.url && (
                <button type="button" onClick={() => void openUrl(result.posted.url!)} className="inline-flex items-center gap-1 underline underline-offset-2">
                  {t("share.open")}
                  <ExternalLink size={12} aria-hidden />
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
