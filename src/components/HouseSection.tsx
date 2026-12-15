import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FileDown, FileUp, Plus, X } from "lucide-react";
import { download, fileName } from "../export/source";
import { dashStyles, defaultHouse, ellipsisStyles, emptyHouse, houseFile, quoteStyles, readHouse, setDefaultHouse, type HouseRule, type HouseStyle } from "../text/houseStyle";
import { Segmented } from "./SettingsDialog";

/** The house style of the publication the text is for: kept in the project, shared as a file. */
export function HouseSection({ house, italian, onChange }: { house?: HouseStyle; italian: boolean; onChange: (h?: HouseStyle) => void }) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  const [wrong, setWrong] = useState(false);
  const [mine, setMine] = useState(() => !!defaultHouse());
  const h = house ?? emptyHouse;
  const patch = (p: Partial<HouseStyle>) => {
    const next = { ...h, ...p };
    onChange(next);
    if (mine) setDefaultHouse(next);
  };
  const rule = (id: string, p: Partial<HouseRule>) => patch({ rules: h.rules.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const input = "min-w-0 rounded-md border border-rule bg-transparent px-2 py-1 text-[13.5px] focus:border-ink focus:outline-none";
  const button = "inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1 text-[13px] hover:border-graphite";
  const choice = <T extends string>(label: string, value: T | undefined, options: readonly T[], set: (v?: T) => void, show: (v: T) => string = (v) => v) => (
    <Row label={label}>
      <Segmented value={value ?? "any"} onChange={(v) => set(v === "any" ? undefined : (v as T))} options={[{ value: "any", label: t("house.any") }, ...options.map((o) => ({ value: o as string, label: show(o) }))]} />
    </Row>
  );
  const check = (label: string, on: boolean | undefined, set: (v: boolean) => void) => (
    <label className="flex items-center gap-2 py-1 text-[13.5px]">
      <input type="checkbox" checked={!!on} onChange={(e) => set(e.target.checked)} className="accent-ink" />
      {label}
    </label>
  );

  return (
    <>
      <p className="mb-4 max-w-[58ch] text-[13.5px] text-graphite">{t("house.intro")}</p>
      <Row label={t("house.name")}>
        <input value={h.name} onChange={(e) => patch({ name: e.target.value })} placeholder={t("house.namePlaceholder")} aria-label={t("house.name")} className={`${input} w-64`} />
      </Row>
      {choice(t("house.quotes"), h.quotes, quoteStyles, (quotes) => patch({ quotes }), (q) => `${q[0]}${t("house.word")}${q[1]}`)}
      {choice(t("house.dash"), h.dash, dashStyles, (dash) => patch({ dash }), (d) => t(d === "–" ? "house.dashShort" : "house.dashLong"))}
      {choice(t("house.ellipsis"), h.ellipsis, ellipsisStyles, (ellipsis) => patch({ ellipsis }), (e) => t(e === "…" ? "house.ellipsisOne" : "house.ellipsisThree"))}
      <Row label={t("house.maxChars")}>
        <input type="number" min={0} step={100} value={h.maxChars ?? ""} onChange={(e) => patch({ maxChars: Math.max(0, Math.round(Number(e.target.value))) || undefined })} aria-label={t("house.maxChars")} className={`${input} w-28 tabular-nums`} />
        <span className="text-[12.5px] text-graphite">{t("house.maxCharsHint")}</span>
      </Row>
      <div className="my-3">
        {italian && check(t("house.accents"), h.accents, (accents) => patch({ accents }))}
        {italian && check(t("house.euphonicD"), h.euphonicD, (euphonicD) => patch({ euphonicD }))}
        {check(t("house.spaces"), h.spaces, (spaces) => patch({ spaces }))}
        {check(t("house.auto"), h.auto, (auto) => patch({ auto }))}
      </div>

      <h3 className="mt-5 text-[14px] font-medium">{t("house.rules")}</h3>
      <p className="mb-2 text-[12.5px] text-graphite">{t("house.rulesHint")}</p>
      <ul className="space-y-1.5">
        {h.rules.map((r) => (
          <li key={r.id} className="grid grid-cols-[1fr_1fr_1.2fr_auto_auto] items-center gap-1.5">
            <input value={r.find} onChange={(e) => rule(r.id, { find: e.target.value })} placeholder={t("house.find")} aria-label={t("house.find")} className={input} />
            <input value={r.replace} onChange={(e) => rule(r.id, { replace: e.target.value })} placeholder={t("house.replace")} aria-label={t("house.replace")} className={input} />
            <input value={r.note ?? ""} onChange={(e) => rule(r.id, { note: e.target.value || undefined })} placeholder={t("house.note")} aria-label={t("house.note")} className={input} />
            <button type="button" aria-pressed={!!r.matchCase} onClick={() => rule(r.id, { matchCase: !r.matchCase || undefined })} title={t("house.matchCase")} aria-label={t("house.matchCase")} className="rounded-md px-1.5 py-1 text-[12.5px] text-graphite hover:bg-desk-deep aria-pressed:bg-ink aria-pressed:text-paper">
              Aa
            </button>
            <button type="button" onClick={() => patch({ rules: h.rules.filter((x) => x.id !== r.id) })} aria-label={t("house.removeRule", { find: r.find })} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
              <X size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => patch({ rules: [...h.rules, { id: `rule-${Date.now().toString(36)}`, find: "", replace: "" }] })} className="mt-2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] hover:bg-desk-deep">
        <Plus size={14} aria-hidden />
        {t("house.addRule")}
      </button>

      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-rule pt-4">
        <button type="button" onClick={() => file.current?.click()} className={button}>
          <FileUp size={14} aria-hidden />
          {t("house.load")}
        </button>
        <button type="button" disabled={!house} onClick={() => void download(new Blob([houseFile(h)], { type: "application/json" }), fileName(h.name || t("house.fileName"), "json"))} className={`${button} disabled:opacity-40`}>
          <FileDown size={14} aria-hidden />
          {t("house.save")}
        </button>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const read = readHouse(await f.text());
            setWrong(!read);
            if (!read) return;
            onChange(read);
            if (mine) setDefaultHouse(read);
          }}
        />
        {check(t("house.default"), mine, (on) => {
          setMine(on);
          setDefaultHouse(on ? h : undefined);
        })}
      </div>
      {wrong && <p role="alert" className="mt-2 text-[13px] text-pencil-red">{t("house.wrongFile")}</p>}
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[11rem_1fr] items-center gap-3 py-1.5">
      <span className="text-[13px] text-graphite">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
