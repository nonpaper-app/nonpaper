import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Check, Copy, LoaderCircle, Plus, Quote, Search } from "lucide-react";
import { searchZotero, ZoteroUnavailable, type ZoteroItem, type ZoteroSettings } from "../integrations/zotero";
import { errorKind } from "../ai/research";

interface Props {
  zotero: ZoteroSettings;
  apiKey?: string;
  onBack: () => void;
  onAdd: (item: ZoteroItem) => void;
  /** Cites the work at the cursor of the open text; absent when no prose text is open. */
  onCite?: (item: ZoteroItem) => void;
  onSetup: () => void;
}

/** Search the writer's Zotero library and bring references into Research. Read only. */
export function ZoteroPanel({ zotero, apiKey, onBack, onAdd, onCite, onSetup }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ZoteroItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, "added" | "copied">>({});
  const abort = useRef<AbortController | null>(null);

  const search = async () => {
    if (!query.trim()) return;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy(true);
    setError(null);
    try {
      setItems(await searchZotero(query.trim(), zotero, apiKey, ctl.signal));
    } catch (e) {
      if (ctl.signal.aborted) return;
      console.warn("[zotero]", e);
      setItems(null);
      setError(e instanceof ZoteroUnavailable ? `zotero.errors.${e.message}` : `research.errors.${errorKind(e)}`);
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col px-4 py-3">
      <button type="button" onClick={onBack} className="mb-2 inline-flex items-center gap-1 self-start text-[12.5px] text-graphite hover:text-ink">
        <ArrowLeft size={13} aria-hidden />
        {t("zotero.back")}
      </button>
      <h3 className="font-book text-[19px] italic">{t("zotero.title")}</h3>
      <p className="mt-1 mb-3 text-[12.5px] text-graphite">{t(zotero.source === "local" ? "zotero.introLocal" : "zotero.introWeb")}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
        className="flex gap-1.5"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("zotero.search")}
          placeholder={t("zotero.placeholder")}
          className="min-w-0 flex-1 rounded-md border border-rule bg-paper px-2.5 py-1 text-[13.5px] focus:border-pencil-blue focus:outline-none"
        />
        <button type="submit" disabled={busy || !query.trim()} aria-label={t("zotero.search")} className="rounded-md bg-ink px-2.5 text-paper disabled:opacity-40">
          {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Search size={14} aria-hidden />}
        </button>
      </form>
      {error && (
        <p className="mt-2 text-[12.5px] text-graphite" role="status">
          {t(error)}{" "}
          <button type="button" onClick={onSetup} className="underline underline-offset-2 hover:text-ink">
            {t("zotero.setup")}
          </button>
        </p>
      )}
      <ol className="mt-3 min-h-0 flex-1 overflow-y-auto">
        {items?.length === 0 && <li className="text-[13px] text-graphite">{t("zotero.none")}</li>}
        {items?.map((it) => (
          <li key={it.key} className="border-b border-rule py-2.5">
            <p className="font-book text-[15px] leading-snug">{it.title}</p>
            <p className="text-[12px] text-graphite">{[it.creators, it.date].filter(Boolean).join(", ")}</p>
            {it.citation && <p className="mt-1 text-[12.5px]">{it.citation}</p>}
            <div className="mt-1.5 flex gap-1.5">
              <button
                type="button"
                disabled={done[it.key] === "added"}
                onClick={() => {
                  onAdd(it);
                  setDone((d) => ({ ...d, [it.key]: "added" }));
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep disabled:opacity-60"
              >
                {done[it.key] === "added" ? <Check size={12} aria-hidden /> : <Plus size={12} aria-hidden />}
                {done[it.key] === "added" ? t("zotero.added") : t("zotero.add")}
              </button>
              {onCite && (
                <button
                  type="button"
                  onClick={() => onCite(it)}
                  title={t("zotero.citeHint")}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep"
                >
                  <Quote size={12} aria-hidden />
                  {t("zotero.cite")}
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(it.citation || it.bib || it.title);
                  setDone((d) => ({ ...d, [it.key]: d[it.key] === "added" ? "added" : "copied" }));
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] text-graphite hover:bg-desk-deep hover:text-ink"
              >
                <Copy size={12} aria-hidden />
                {t("zotero.copy")}
              </button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
