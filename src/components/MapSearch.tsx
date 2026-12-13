import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Search, X } from "lucide-react";
import { searchPlaces, type Found } from "../maps/geocode";

interface Props {
  /** Called with the chosen result: the map moves there; the caller decides what else happens. */
  onPick: (f: Found) => void;
  placeholder: string;
}

/** The search box over a map: an address, a place name, coordinates or a map link. Searches on Enter. */
export function MapSearch({ onPick, placeholder }: Props) {
  const { t, i18n } = useTranslation();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);

  const run = async () => {
    if (!q.trim()) return;
    abort.current?.abort();
    abort.current = new AbortController();
    setBusy(true);
    setError("");
    try {
      const found = await searchPlaces(q.trim(), i18n.language.slice(0, 2), abort.current.signal);
      if (found.length === 1) pick(found[0]);
      else setResults(found);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(t("atlas.search.failed"));
    } finally {
      setBusy(false);
    }
  };
  const pick = (f: Found) => {
    setResults(null);
    onPick(f);
  };

  return (
    <div className="absolute top-2.5 right-2.5 z-[500] w-[min(320px,calc(100%-70px))] font-ui">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
        className="flex items-center gap-1.5 rounded-md bg-paper px-2 shadow-[0_0_0_1px_var(--color-rule),0_6px_18px_-10px_rgb(0_0_0/0.4)]"
      >
        {busy ? <Loader2 size={14} className="shrink-0 animate-spin text-graphite" aria-hidden /> : <Search size={14} className="shrink-0 text-graphite" aria-hidden />}
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setResults(null);
            setError("");
          }}
          onKeyDown={(e) => e.key === "Escape" && (setResults(null), setQ(""))}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent py-1.5 text-[13px] text-ink outline-none placeholder:text-graphite"
        />
        {q && (
          <button type="button" onClick={() => (setQ(""), setResults(null), setError(""))} aria-label={t("atlas.search.clear")} className="rounded p-0.5 text-graphite hover:text-ink">
            <X size={13} />
          </button>
        )}
      </form>
      {(results || error) && (
        <div className="mt-1 max-h-64 overflow-y-auto rounded-md bg-paper p-1 text-[13px] shadow-[0_0_0_1px_var(--color-rule),0_12px_28px_-14px_rgb(0_0_0/0.45)]">
          {error ? (
            <p className="px-2 py-1.5 text-pencil-red">{error}</p>
          ) : results!.length === 0 ? (
            <p className="px-2 py-1.5 text-graphite">{t("atlas.search.none")}</p>
          ) : (
            <ul>
              {results!.map((r) => (
                <li key={`${r.lat},${r.lng}`}>
                  <button type="button" onClick={() => pick(r)} className="w-full rounded px-2 py-1.5 text-left leading-snug hover:bg-desk-deep focus:bg-desk-deep focus:outline-none">
                    <span className="block font-medium text-ink">{r.name.split(", ")[0]}</span>
                    {r.name.includes(", ") && <span className="block truncate text-[12px] text-graphite">{r.name.split(", ").slice(1).join(", ")}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="px-2 pt-1 pb-0.5 text-[11px] text-graphite">{t("atlas.search.credit")}</p>
        </div>
      )}
    </div>
  );
}
