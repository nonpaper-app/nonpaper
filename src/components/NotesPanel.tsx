import { useTranslation } from "react-i18next";

interface Props {
  title: string;
  value: string;
  onChange: (value: string) => void;
}

/** The notebook: the author's notes on the open item. Available even with the door closed. */
export function NotesPanel({ title, value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col p-4">
      <label htmlFor="notes" className="sr-only">
        {t("panel.notes")}
      </label>
      <textarea
        id="notes"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("notes.placeholder", { title })}
        className="notebook min-h-0 flex-1 resize-none bg-transparent font-book text-[15px] leading-[26px] focus:outline-none"
      />
      <p className="mt-3 text-[12px] text-graphite">{t("notes.hint")}</p>
    </div>
  );
}
