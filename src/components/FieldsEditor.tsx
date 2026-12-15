import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import type { FieldDef } from "../project/lists";
import { Segmented } from "./SettingsDialog";

/** The writer's own fields: each has a name and a type, and shows in the Card and as a column of the outline. */
export function FieldsEditor({ fields, onChange }: { fields: FieldDef[]; onChange: (f: FieldDef[]) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [type, setType] = useState<FieldDef["type"]>("text");
  return (
    <section className="mb-7">
      <h3 className="text-[14px] font-medium">{t("fields.title")}</h3>
      <p className="mb-2 text-[12.5px] text-graphite">{t("fields.hint")}</p>
      <ul className="divide-y divide-rule border-y border-rule">
        {fields.map((f) => (
          <li key={f.id} className="flex items-center gap-2 py-1">
            <input value={f.name} onChange={(e) => onChange(fields.map((x) => (x.id === f.id ? { ...x, name: e.target.value } : x)))} aria-label={t("lists.name")} className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-1 text-[13.5px] hover:bg-desk-deep focus:bg-paper focus:shadow-[0_0_0_1px_var(--color-rule)] focus:outline-none" />
            <span className="text-[12.5px] text-graphite">{t(`fields.types.${f.type}`)}</span>
            <button type="button" onClick={() => onChange(fields.filter((x) => x.id !== f.id))} aria-label={t("lists.remove", { name: f.name })} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
              <X size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onChange([...fields, { id: `field-${Date.now().toString(36)}`, name: name.trim(), type }]);
          setName("");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("lists.new")} aria-label={`${t("fields.title")}: ${t("lists.new")}`} className="w-56 rounded-md border border-rule bg-transparent px-2 py-1 text-[13.5px] focus:border-ink focus:outline-none" />
        <Segmented value={type} onChange={setType} options={(["text", "date", "check"] as const).map((v) => ({ value: v, label: t(`fields.types.${v}`) }))} />
        <button type="submit" disabled={!name.trim()} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] hover:bg-desk-deep disabled:opacity-40">
          <Plus size={14} aria-hidden />
          {t("lists.add")}
        </button>
      </form>
    </section>
  );
}
