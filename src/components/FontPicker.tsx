import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown } from "lucide-react";
import { Menu } from "./Menu";
import { bundledFonts, canAskForFonts, systemFonts } from "../editor/fonts";

interface Props {
  /** The family in use; undefined for the default (the style's or the page's). */
  value: string | undefined;
  onChange: (family: string | undefined) => void;
  /** What "default" means here, shown when no family is set. */
  defaultLabel: string;
  triggerClassName?: string;
}

const LIMIT = 400;
const bare = (f: string) => f.replace(/^["']|["']$/g, "");
const shown = (f: string) => bare(f).replace(/ Variable$/, "");

/** Every font on the computer, each shown in its own face, with a search field. */
export function FontPicker({ value, onChange, defaultLabel, triggerClassName = "" }: Props) {
  const { t } = useTranslation();
  const current = value ? bare(value) : undefined;
  return (
    <Menu
      label={t("format.font")}
      align="left"
      triggerClassName={triggerClassName}
      trigger={
        <>
          <span className="truncate" style={current ? { fontFamily: `"${current}"` } : undefined}>
            {current ? shown(current) : defaultLabel}
          </span>
          <ChevronDown size={13} className="shrink-0 text-graphite" aria-hidden />
        </>
      }
    >
      {(close) => (
        <FontList
          current={current}
          defaultLabel={defaultLabel}
          onPick={(f) => {
            onChange(f);
            close();
          }}
        />
      )}
    </Menu>
  );
}

function FontList({ current, defaultLabel, onPick }: { current?: string; defaultLabel: string; onPick: (f: string | undefined) => void }) {
  const { t } = useTranslation();
  const [fonts, setFonts] = useState<string[] | null>(null);
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => {
    void systemFonts().then((f) => {
      setFonts(f);
      setAll(!canAskForFonts() || f.length > 80);
    });
  }, []);
  const match = (f: string) => !q || f.toLowerCase().includes(q.trim().toLowerCase());
  const system = useMemo(() => (fonts ?? []).filter((f) => !bundledFonts.includes(f) && match(f)), [fonts, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const row = (f: string | undefined, label: string) => (
    <button
      key={f ?? "default"}
      type="button"
      role="menuitemradio"
      aria-checked={current === f}
      onClick={() => onPick(f)}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[15px] hover:bg-desk-deep"
      style={f ? { fontFamily: `"${f}", var(--font-ui)` } : undefined}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {current === f && <Check size={14} className="shrink-0" aria-hidden />}
    </button>
  );
  const head = (s: string) => <p className="px-2 pt-2.5 pb-1 text-[11.5px] font-semibold text-graphite">{s}</p>;
  return (
    <div className="w-72">
      <div className="p-1.5">
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("format.fontSearch")}
          aria-label={t("format.fontSearch")}
          className="w-full rounded-md border border-rule bg-transparent px-2 py-1 text-[13px] focus:border-ink focus:outline-none"
        />
      </div>
      <div className="max-h-80 overflow-y-auto px-1 pb-1">
        {!q && row(undefined, defaultLabel)}
        {bundledFonts.some(match) && head(t("format.fontsBundled"))}
        {bundledFonts.filter(match).map((f) => row(f, shown(f)))}
        {head(t("format.fontsComputer"))}
        {fonts === null && <p className="px-2 py-1 text-[12.5px] text-graphite">{t("format.fontsLoading")}</p>}
        {system.slice(0, LIMIT).map((f) => row(f, f))}
        {system.length > LIMIT && <p className="px-2 py-1 text-[12px] text-graphite">{t("format.fontsMore", { n: system.length - LIMIT })}</p>}
        {fonts !== null && !all && (
          <button
            type="button"
            onClick={() =>
              void systemFonts(true).then((f) => {
                setFonts(f);
                setAll(true);
              })
            }
            className="mx-2 my-1.5 rounded-md border border-rule px-2 py-1 text-[12.5px] hover:bg-desk-deep"
          >
            {t("format.fontsAsk")}
          </button>
        )}
      </div>
    </div>
  );
}
