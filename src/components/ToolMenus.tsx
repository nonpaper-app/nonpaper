import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { Check } from "lucide-react";
import { useKeyHint } from "../commands";
import { copyFormat, hasFormat, pasteFormat, pastePlain } from "../editor/formatClipboard";
import { changeEditorPrefs, editorPrefs } from "../editor/prefs";
import { tidy, type Tidy } from "../editor/tidy";
import { clearRevisions, toolsOf } from "../editor/tools";
import { revisionColours } from "../screenplay/elements";

const row = "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13.5px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none disabled:opacity-40";
const Head = ({ children }: { children: ReactNode }) => <p className="px-2 pt-2 pb-1 text-[11.5px] font-semibold text-graphite">{children}</p>;

/** Characters a keyboard hides, for prose in Italian and English and the languages quoted in it. */
const CHARACTERS = [
  "«", "»", "“", "”", "„", "‘", "’", "‹", "›", "…", "–", "—",
  "À", "È", "É", "Ì", "Ò", "Ù", "Ç", "Ñ", "Ø", "Å", "Æ", "Œ",
  "à", "è", "é", "ì", "ò", "ù", "ç", "ñ", "ø", "å", "æ", "œ",
  "ä", "ö", "ü", "ß", "ê", "î", "ô", "û", "ë", "ï", "š", "č",
  "ž", "ć", "đ", "ł", "ș", "ț", "¿", "¡", "§", "¶", "†", "‡",
  "°", "×", "÷", "±", "½", "¼", "¾", "‰", "′", "″", "€", "£",
  "¥", "©", "®", "™", "•", "·", "*", "⁂", "☙", "♪", "♥", "☞",
];
/** Invisible ones, which need a name. */
const SPACES = { nbsp: " ", thin: " ", hyphen: "‑", soft: "­" } as const;

/** Insert: date, time, page break, characters. */
export function InsertItems({ editor, close }: { editor: Editor; close: () => void }) {
  const { t } = useTranslation();
  const hint = useKeyHint();
  const language = toolsOf(editor)?.language() ?? "it";
  const now = new Date();
  const put = (text: string) => {
    // With the look of the words around it, and no quote or dash changed on the way.
    editor.chain().focus().command(({ tr }) => !!tr.insertText(text)).run();
    close();
  };
  const dates = [
    new Intl.DateTimeFormat(language, { dateStyle: "full" }).format(now),
    new Intl.DateTimeFormat(language, { dateStyle: "long" }).format(now),
    new Intl.DateTimeFormat(language, { day: "2-digit", month: "2-digit", year: "numeric" }).format(now),
    new Intl.DateTimeFormat(language, { timeStyle: "short" }).format(now),
  ];
  return (
    <>
      <button type="button" role="menuitem" className={row} onClick={() => (editor.chain().focus().insertPageBreak().run(), close())}>
        {t("tools.pageBreak")}
        <span className="ml-auto text-[12px] text-graphite">{hint("pageBreak").trim().replace(/[()]/g, "")}</span>
      </button>
      <Head>{t("tools.dateTime")}</Head>
      {dates.map((d) => (
        <button key={d} type="button" role="menuitem" className={row} onClick={() => put(d)}>
          {d}
        </button>
      ))}
      <Head>{t("tools.characters")}</Head>
      <div className="grid grid-cols-12 gap-px px-1">
        {CHARACTERS.map((c) => (
          <button key={c} type="button" role="menuitem" onClick={() => put(c)} className="flex size-6 items-center justify-center rounded font-book text-[15px] hover:bg-desk-deep focus:bg-desk-deep focus:outline-none">
            {c}
          </button>
        ))}
      </div>
      <div className="mt-1">
        {(Object.keys(SPACES) as (keyof typeof SPACES)[]).map((k) => (
          <button key={k} type="button" role="menuitem" className={row} onClick={() => put(SPACES[k])}>
            {t(`tools.spaces.${k}`)}
          </button>
        ))}
      </div>
    </>
  );
}

/** Tools: formatting copied and pasted, tidying, what the page shows, revision colours. */
export function ToolItems({ editor, close }: { editor: Editor; close: () => void }) {
  const { t } = useTranslation();
  const hint = useKeyHint();
  const prefs = editorPrefs.use();
  const options = toolsOf(editor);
  const item = (id: string, label: string, run: () => void, disabled = false) => (
    <button key={id} type="button" role="menuitem" disabled={disabled} className={row} onClick={() => (close(), run())}>
      {label}
      <span className="ml-auto text-[12px] text-graphite">{hint(id).trim().replace(/[()]/g, "")}</span>
    </button>
  );
  const toggle = (id: "pages" | "ruler" | "completion") => (
    <button key={id} type="button" role="menuitemcheckbox" aria-checked={prefs[id]} className={row} onClick={() => (changeEditorPrefs({ [id]: !prefs[id] }), close())}>
      <span className="flex-1">{t(`editorPrefs.${id}`)}</span>
      {prefs[id] && <Check size={13} aria-hidden />}
    </button>
  );
  const colour = options?.revision?.now() ?? null;
  return (
    <>
      <Head>{t("tools.formatting")}</Head>
      {item("copyFormat", t("commands.copyFormat"), () => copyFormat(editor))}
      {item("pasteFormat", t("commands.pasteFormat"), () => pasteFormat(editor), !hasFormat())}
      {item("pastePlain", t("commands.pastePlain"), () => pastePlain(editor))}
      <Head>{t(editor.state.selection.empty ? "tools.tidyAll" : "tools.tidySelection")}</Head>
      {(["spaces", "empty", "curly", "straight"] as Tidy[]).map((k) => item(`tidy-${k}`, t(`tools.tidy.${k}`), () => tidy(editor, k, options?.language())))}
      <Head>{t("tools.show")}</Head>
      {(["pages", "ruler", "completion"] as const).map(toggle)}
      {options?.revision && (
        <>
          <Head>{t("tools.revision")}</Head>
          <div role="group" aria-label={t("tools.revision")} className="flex flex-wrap gap-1.5 px-2 py-1">
            {revisionColours.map((c) => (
              <button
                key={c}
                type="button"
                role="menuitemradio"
                aria-checked={colour === c}
                aria-label={t(`screenplay.colours.${c}`)}
                title={t(`screenplay.colours.${c}`)}
                onClick={() => (options.revision!.set(colour === c ? null : c), close())}
                className="np-rev-swatch size-6 rounded-full aria-checked:outline-2 aria-checked:outline-offset-2 aria-checked:outline-ink"
                data-rev={c}
              />
            ))}
          </div>
          {item("revisionOff", t("tools.revisionOff"), () => options.revision!.set(null), !colour)}
          {item("revisionClear", t("tools.revisionClear"), () => clearRevisions(editor))}
        </>
      )}
    </>
  );
}
