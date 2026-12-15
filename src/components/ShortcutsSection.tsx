import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw, X } from "lucide-react";
import { RESERVED, comboOf, commands, conflicts, keyChoices, keysOf, listening, setKeys, showCombo } from "../commands";

const groups = ["app", "text", "paragraph", "tools"] as const;

/** Every command and its keys: click the keys, press the new ones. Kept on this computer. */
export function ShortcutsSection() {
  const { t } = useTranslation();
  const choices = keyChoices.use();
  const [waiting, setWaiting] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const clashes = conflicts(choices);

  useEffect(() => {
    if (!waiting) return;
    listening.now = true;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") return setWaiting(null);
      const combo = comboOf(e);
      if (!combo) return;
      if (RESERVED.has(combo)) return setRefused(combo);
      setKeys(waiting, combo);
      setRefused(null);
      setWaiting(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      listening.now = false;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [waiting]);

  return (
    <>
      <p className="mb-4 max-w-[58ch] text-[13.5px] text-graphite">{t("shortcuts.intro")}</p>
      {refused && (
        <p role="alert" className="mb-3 text-[13px] text-pencil-red">
          {t("shortcuts.reserved", { keys: showCombo(refused) })}
        </p>
      )}
      {groups.map((g) => (
        <section key={g} className="mb-6">
          <h3 className="mb-1 text-[14px] font-medium">{t(`shortcuts.groups.${g}`)}</h3>
          <ul className="divide-y divide-rule border-y border-rule">
            {commands
              .filter((c) => c.group === g)
              .map((c) => {
                const keys = keysOf(c.id, choices);
                const clash = keys ? clashes.get(keys)?.filter((id) => id !== c.id) : undefined;
                return (
                  <li key={c.id} className="flex min-h-9 items-center gap-2 py-1 text-[13.5px]">
                    <span className="min-w-0 flex-1">
                      {t(`commands.${c.id}`)}
                      {clash?.length ? <span className="block text-[12px] text-pencil-red">{t("shortcuts.clash", { names: clash.map((id) => t(`commands.${id}`)).join(", ") })}</span> : null}
                    </span>
                    <button
                      type="button"
                      aria-label={t("shortcuts.change", { name: t(`commands.${c.id}`) })}
                      onClick={() => {
                        setRefused(null);
                        setWaiting(waiting === c.id ? null : c.id);
                      }}
                      onBlur={() => setWaiting((w) => (w === c.id ? null : w))}
                      className={`min-w-28 rounded-md border px-2 py-0.5 text-center tabular-nums ${waiting === c.id ? "border-ink" : "border-rule hover:border-graphite"} ${keys ? "" : "text-graphite"}`}
                    >
                      {waiting === c.id ? t("shortcuts.press") : keys ? showCombo(keys) : t("shortcuts.none")}
                    </button>
                    <button type="button" disabled={!keys} onClick={() => setKeys(c.id, null)} aria-label={t("shortcuts.clear", { name: t(`commands.${c.id}`) })} title={t("shortcuts.clearShort")} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink disabled:opacity-25">
                      <X size={14} aria-hidden />
                    </button>
                    <button type="button" disabled={!(c.id in choices)} onClick={() => setKeys(c.id, c.keys)} aria-label={t("shortcuts.reset", { name: t(`commands.${c.id}`) })} title={t("shortcuts.resetShort")} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink disabled:opacity-25">
                      <RotateCcw size={13} aria-hidden />
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
      <button type="button" disabled={!Object.keys(choices).length} onClick={() => keyChoices.set({})} className="rounded-md border border-rule px-2.5 py-1 text-[13px] hover:border-graphite disabled:opacity-40">
        {t("shortcuts.resetAll")}
      </button>
    </>
  );
}
