import { useState } from "react";
import { useTranslation } from "react-i18next";
import { sampleAdvice, type PersonaId } from "../data/sample";

const personas: PersonaId[] = ["editor", "beta", "continuity"];

type Message = { from: "you" | PersonaId; text: string; pending?: boolean };

export function AdvisorPanel() {
  const { t } = useTranslation();
  const [persona, setPersona] = useState<PersonaId>("editor");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);

  const ask = () => {
    const text = draft.trim() || t("advisor.placeholder").replace("…", "");
    const who = persona;
    setDraft("");
    setMessages((m) => [...m, { from: "you", text }, { from: who, text: "", pending: true }]);
    window.setTimeout(() => {
      setMessages((m) =>
        m.map((msg, i) => (i === m.length - 1 && msg.pending ? { from: who, text: sampleAdvice[who] } : msg)),
      );
    }, 1100);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-rule p-4">
        <p className="text-[13px] text-graphite">{t("advisor.intro")}</p>
        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-semibold">{t("advisor.persona")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {personas.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={persona === p}
                onClick={() => setPersona(p)}
                className={`rounded-full border px-2.5 py-0.5 text-[13px] ${
                  persona === p
                    ? "border-pencil-blue bg-blue-wash text-pencil-blue"
                    : "border-rule text-graphite hover:border-graphite"
                }`}
              >
                {t(`advisor.personas.${p}`)}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <ol className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {messages.map((m, i) =>
          m.from === "you" ? (
            <li key={i} className="ml-8 rounded-md bg-desk-deep px-3 py-2 text-[13.5px]">
              <span className="sr-only">{t("advisor.you")}: </span>
              {m.text}
            </li>
          ) : (
            <li key={i} className="arrive border-l-2 border-pencil-blue pl-3">
              <span className="text-[12.5px] font-semibold text-pencil-blue">{t(`advisor.personas.${m.from}`)}</span>
              <p className="mt-0.5 font-book text-[14.5px] leading-relaxed">
                {m.pending ? <span className="text-graphite italic">{t("advisor.thinking")}</span> : m.text}
              </p>
            </li>
          ),
        )}
        {messages.length > 0 && <li className="text-[12px] text-graphite">{t("advisor.sample")}</li>}
      </ol>

      <form
        className="border-t border-rule p-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <label htmlFor="advisor-q" className="sr-only">
          {t("advisor.placeholder")}
        </label>
        <textarea
          id="advisor-q"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("advisor.placeholder")}
          rows={2}
          className="w-full resize-none rounded-md border border-rule bg-paper px-3 py-2 text-[14px] focus:border-pencil-blue focus:outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask();
          }}
        />
        <button
          type="submit"
          className="mt-2 w-full rounded-md bg-pencil-blue px-3 py-1.5 text-[13.5px] font-medium text-paper hover:bg-pencil-blue/90"
        >
          {t("advisor.ask")}
        </button>
      </form>
    </div>
  );
}
