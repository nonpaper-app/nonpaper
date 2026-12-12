import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, History, Trash2 } from "lucide-react";
import type { SceneVersion } from "../project/format";
import { diffStats, diffWords } from "../text/diff";

interface Props {
  title: string;
  versions: SceneVersion[];
  /** The scene as it is now, as plain text with one line per paragraph. */
  current: () => string;
  toText: (html: string) => string;
  onSnapshot: (label: string) => void;
  onRestore: (v: SceneVersion) => void;
  onDelete: (id: string) => void;
}

/** Versions of a scene, like sheets of carbon paper: save one before rewriting, compare, go back. */
export function VersionsPanel({ title, versions, current, toText, onSnapshot, onRestore, onDelete }: Props) {
  const { t, i18n } = useTranslation();
  const [label, setLabel] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const shown = versions.find((v) => v.id === open);
  const df = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" });
  const parts = useMemo(() => (shown ? diffWords(toText(shown.html), current()) : []), [shown, current, toText]);
  const stats = diffStats(parts);

  return (
    <div className="flex h-full flex-col">
      <form
        className="border-b border-rule p-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSnapshot(label.trim());
          setLabel("");
        }}
      >
        <p className="text-[13px] text-graphite">{t("versions.intro", { title })}</p>
        <div className="mt-3 flex gap-2">
          <label htmlFor="version-label" className="sr-only">
            {t("versions.label")}
          </label>
          <input
            id="version-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t("versions.labelPlaceholder")}
            className="min-w-0 flex-1 rounded-md border border-rule bg-paper px-2.5 py-1 text-[13px] focus:border-ink focus:outline-none"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-[12.5px] font-medium text-paper hover:bg-ink/85">
            <Camera size={13} aria-hidden />
            {t("versions.save")}
          </button>
        </div>
      </form>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {versions.length === 0 && <p className="p-4 font-book text-[15px] text-graphite italic">{t("versions.none")}</p>}
        <ol>
          {[...versions].reverse().map((v) => (
            <li key={v.id} className={`border-b border-rule px-4 py-2.5 ${open === v.id ? "bg-desk-deep/60" : ""}`}>
              <button type="button" aria-expanded={open === v.id} onClick={() => setOpen(open === v.id ? null : v.id)} className="block w-full text-left">
                <span className="text-[13.5px] font-medium">{v.label || t("versions.untitled")}</span>
                <span className="block text-[12px] text-graphite tabular-nums">{df.format(new Date(v.at))}</span>
              </button>
              {open === v.id && (
                <>
                  <p className="mt-2 text-[12px] text-graphite">
                    {stats.added + stats.removed === 0 ? t("versions.same") : t("versions.stats", stats)}
                  </p>
                  <div className="mt-2 max-h-[45vh] overflow-y-auto rounded-md border border-rule bg-paper p-3 font-book text-[14.5px] leading-relaxed whitespace-pre-wrap">
                    {parts.map((p, i) =>
                      p.op === "same" ? (
                        <span key={i}>{p.text}</span>
                      ) : p.op === "del" ? (
                        <del key={i} className="mr-1 text-graphite decoration-graphite" title={t("versions.removed")}>
                          {p.text}
                        </del>
                      ) : (
                        <ins key={i} className="bg-yellow-200/60 no-underline" title={t("versions.added")}>
                          {p.text}
                        </ins>
                      ),
                    )}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onRestore(v)}
                      title={t("versions.restoreHint")}
                      className="inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1 text-[12.5px] hover:border-graphite"
                    >
                      <History size={13} aria-hidden />
                      {t("versions.restore")}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(v.id)}
                      aria-label={t("versions.delete")}
                      title={t("versions.delete")}
                      className="ml-auto rounded-md p-1 text-graphite hover:bg-desk-deep hover:text-ink"
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
