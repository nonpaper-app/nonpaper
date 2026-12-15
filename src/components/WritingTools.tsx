import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { BookOpenText, ChevronDown, Copy, LoaderCircle, Pause, Play, Shuffle, Square, UserPlus, X } from "lucide-react";
import { hasSystemDictionary, lookInDictionary } from "../tools/dictionary";
import { wordFrequency } from "../tools/frequency";
import { isDated, makeNames, origins, periodOf, periods, type Gender, type Origin, type Period } from "../tools/names";
import { clock, type SessionTimer } from "../tools/sessionTimer";
import { likeCase, loadThesaurus, lookUp, type Thesaurus } from "../tools/thesaurus";
import { Menu } from "./Menu";
import { Segmented } from "./SettingsDialog";

export const toolTabs = ["synonyms", "names", "words", "timer"] as const;
export type ToolTab = (typeof toolTabs)[number];

interface Props {
  tab: ToolTab;
  onTab: (t: ToolTab) => void;
  onClose: () => void;
  editor: Editor | null;
  /** The open page can be written on (not a galley, nor a closed view). */
  editable: boolean;
  lang: "it" | "en";
  storyYear: number;
  /** Characters already in the project, and adding one. */
  taken: string[];
  onCharacter: (name: string) => void;
  /** Plain text of the open document, and of every scene. */
  openText: string;
  manuscriptText: () => string[];
  timer: SessionTimer;
}

const field = "rounded-md border border-rule bg-transparent px-2.5 py-1.5 text-[14px] focus:border-ink focus:outline-none";
const soft = "inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1.5 text-[13.5px] hover:border-graphite disabled:opacity-40";
const strong = "inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40";

/** Synonyms and dictionary, names for characters, the most used words, a timed session. All of it on this computer, without AI. */
export function WritingTools(props: Props) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={props.onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-labelledby="tools-title"
      className="m-auto w-[min(42rem,calc(100vw-2rem))] rounded-xl bg-paper p-0 text-[13.5px] text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_60px_-30px_rgb(0_0_0/0.5)] backdrop:bg-ink/25"
    >
      <div className="flex h-[min(38rem,88vh)] flex-col p-6">
        <div className="mb-4 flex items-start">
          <h2 id="tools-title" className="flex-1 text-[20px] font-medium">{t("writingTools.title")}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label={t("writingTools.close")} className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink">
            <X size={17} aria-hidden />
          </button>
        </div>
        <div className="mb-5">
          <Segmented value={props.tab} onChange={props.onTab} options={toolTabs.map((id) => ({ value: id, label: t(`writingTools.tabs.${id}`) }))} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {props.tab === "synonyms" && <Synonyms {...props} close={() => ref.current?.close()} />}
          {props.tab === "names" && <Names {...props} />}
          {props.tab === "words" && <Words {...props} />}
          {props.tab === "timer" && <Timer {...props} close={() => ref.current?.close()} />}
        </div>
      </div>
    </dialog>
  );
}

/** The word selected in the text, or the one the cursor is in. */
export function wordAt(editor: Editor): { word: string; from: number; to: number } | null {
  const { from, to, empty, $from } = editor.state.selection;
  if (!empty) {
    const text = editor.state.doc.textBetween(from, to, "\n", "\n");
    const word = text.trim();
    if (!word || word.includes("\n") || word.length > 60) return null;
    const start = from + (text.length - text.trimStart().length);
    return { word, from: start, to: start + word.length };
  }
  if (!$from.parent.isTextblock) return null;
  // A picture or a note inside the line takes one place, as in the document.
  const line = $from.parent.textBetween(0, $from.parent.content.size, undefined, "￼");
  const at = $from.parentOffset;
  const before = /[\p{L}\p{M}-]*$/u.exec(line.slice(0, at))![0];
  const after = /^[\p{L}\p{M}-]*/u.exec(line.slice(at))![0];
  const word = before + after;
  return word ? { word, from: from - before.length, to: from + after.length } : null;
}

function Synonyms({ editor, editable, lang, close }: Props & { close: () => void }) {
  const { t } = useTranslation();
  const target = useMemo(() => (editor && editable ? wordAt(editor) : null), [editor, editable]);
  const [word, setWord] = useState(target?.word ?? "");
  const [book, setBook] = useState<Thesaurus | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    setBook(null);
    setFailed(false);
    loadThesaurus(lang).then((b) => !gone && setBook(b), (e) => (console.error(e), !gone && setFailed(true)));
    return () => {
      gone = true;
    };
  }, [lang]);
  const found = useMemo(() => (book && word.trim() ? lookUp(book, word, lang) : []), [book, word, lang]);
  // A synonym takes the place of the word it was asked for, not of another typed here since.
  const canReplace = !!target && word.trim() === target.word;
  const use = (s: string) => {
    if (!editor || !target || !canReplace) return setWord(s);
    const now = editor.state.doc.textBetween(target.from, target.to, "\n", "￼");
    if (now !== target.word) return setWord(s);
    const { tr } = editor.state;
    editor.view.dispatch(tr.insertText(likeCase(s, target.word), target.from, target.to));
    close();
    editor.commands.focus();
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <input autoFocus value={word} onChange={(e) => setWord(e.target.value)} placeholder={t("writingTools.synonyms.word")} aria-label={t("writingTools.synonyms.word")} className={`${field} w-64`} />
        <button type="button" disabled={!word.trim()} onClick={() => void lookInDictionary(word, lang)} className={soft}>
          <BookOpenText size={14} aria-hidden />
          {t(hasSystemDictionary() ? "writingTools.synonyms.mac" : lang === "it" ? "writingTools.synonyms.treccani" : "writingTools.synonyms.wiktionary")}
        </button>
      </div>
      {!hasSystemDictionary() && <p className="mt-1.5 text-[12.5px] text-graphite">{t("writingTools.synonyms.online")}</p>}
      {failed && <p role="alert" className="mt-4 text-pencil-red">{t("writingTools.synonyms.failed")}</p>}
      {!failed && !book && (
        <p role="status" className="mt-4 flex items-center gap-1.5 text-graphite">
          <LoaderCircle size={14} className="animate-spin" aria-hidden />
          {t("writingTools.synonyms.loading")}
        </p>
      )}
      {book && word.trim() && !found.length && <p className="mt-4 text-graphite">{t("writingTools.synonyms.none")}</p>}
      {found.length > 0 && <p className="mt-4 text-[12.5px] text-graphite">{t(canReplace ? "writingTools.synonyms.replaceHint" : "writingTools.synonyms.followHint")}</p>}
      {found.map((f) => (
        <section key={f.word} className="mt-4">
          <h3 className="text-[15px] font-medium">{f.word}</h3>
          <ul>
            {f.groups.map((g, i) => (
              <li key={i} className="flex flex-wrap gap-1 border-b border-rule py-2">
                {g.map((s) => (
                  <button key={s} type="button" onClick={() => use(s)} className="rounded-md px-2 py-0.5 text-[14px] hover:bg-desk-deep">
                    {s}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-5 text-[12px] text-graphite">{t(`writingTools.synonyms.source.${lang}`)}</p>
    </>
  );
}

function Names({ lang, storyYear, taken, onCharacter }: Props) {
  const { t } = useTranslation();
  const [origin, setOrigin] = useState<Origin>(lang);
  const [gender, setGender] = useState<Gender | "any">("any");
  // Grown-ups of the story were born some thirty years before it.
  const [period, setPeriod] = useState<Period>(() => periodOf(storyYear - 30));
  const [starts, setStarts] = useState("");
  const [round, setRound] = useState(0);
  const [added, setAdded] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const names = useMemo(
    () => makeNames({ origin, period, starts, ...(gender !== "any" && { gender }) }, 12, taken),
    // New names when the writer asks or changes the choice, not when one is added to the project.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [origin, gender, period, starts, round],
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Menu
          label={t("writingTools.names.origin")}
          align="left"
          triggerClassName={soft}
          trigger={
            <>
              {t(`writingTools.names.origins.${origin}`)}
              <ChevronDown size={13} aria-hidden />
            </>
          }
        >
          {(close) =>
            origins.map((o) => (
              <button key={o} type="button" role="menuitemradio" aria-checked={o === origin} onClick={() => (setOrigin(o), close())} className="flex w-full rounded-md px-2.5 py-1.5 text-left hover:bg-desk-deep focus:bg-desk-deep focus:outline-none">
                {t(`writingTools.names.origins.${o}`)}
              </button>
            ))
          }
        </Menu>
        <Segmented value={gender} onChange={setGender} options={(["any", "f", "m"] as const).map((g) => ({ value: g, label: t(`writingTools.names.genders.${g}`) }))} />
        {isDated(origin) && <Segmented value={period} onChange={setPeriod} options={periods.map((p) => ({ value: p, label: t(`writingTools.names.periods.${p}`) }))} />}
        <input value={starts} onChange={(e) => setStarts(e.target.value)} placeholder={t("writingTools.names.starts")} aria-label={t("writingTools.names.starts")} className={`${field} w-32 py-1`} />
        <button type="button" onClick={() => setRound(round + 1)} className={strong}>
          <Shuffle size={14} aria-hidden />
          {t("writingTools.names.more")}
        </button>
      </div>
      {!names.length && <p className="mt-5 text-graphite">{t("writingTools.names.none")}</p>}
      <ul className="mt-4 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {names.map((n) => (
          <li key={n} className="flex items-center gap-1 border-b border-rule py-1.5">
            <span className="min-w-0 flex-1 truncate text-[15px]">{n}</span>
            <button
              type="button"
              title={t("writingTools.names.copy")}
              aria-label={`${t("writingTools.names.copy")}: ${n}`}
              onClick={() => void navigator.clipboard.writeText(n).then(() => setCopied(n))}
              className="rounded p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
            >
              <Copy size={14} aria-hidden />
            </button>
            <button
              type="button"
              disabled={added.includes(n)}
              title={t("writingTools.names.add")}
              aria-label={`${t("writingTools.names.add")}: ${n}`}
              onClick={() => {
                onCharacter(n);
                setAdded([...added, n]);
              }}
              className="rounded p-1.5 text-graphite hover:bg-desk-deep hover:text-ink disabled:opacity-40"
            >
              <UserPlus size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="mt-3 min-h-5 text-[12.5px] text-graphite">
        {added.length ? t("writingTools.names.added", { name: added.at(-1) }) : copied ? t("writingTools.names.copied", { name: copied }) : ""}
      </p>
    </>
  );
}

function Words({ lang, openText, manuscriptText }: Props) {
  const { t, i18n } = useTranslation();
  const [where, setWhere] = useState<"open" | "all">("all");
  const [common, setCommon] = useState(false);
  const nf = new Intl.NumberFormat(i18n.language);
  const f = useMemo(
    () => wordFrequency(where === "open" ? [openText] : manuscriptText(), lang, common),
    // The dialog covers the text: it cannot change while this is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [where, lang, common],
  );
  const top = f.words[0]?.count ?? 1;
  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <Segmented value={where} onChange={setWhere} options={(["all", "open"] as const).map((w) => ({ value: w, label: t(`writingTools.words.${w}`) }))} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={common} onChange={(e) => setCommon(e.target.checked)} className="accent-ink" />
          {t("writingTools.words.common")}
        </label>
      </div>
      <p className="mt-3 text-graphite">{t("writingTools.words.total", { total: nf.format(f.total), different: nf.format(f.different) })}</p>
      <ol className="mt-3">
        {f.words.slice(0, 200).map((w) => (
          <li key={w.word} className="grid grid-cols-[12rem_1fr_4rem] items-center gap-3 py-1">
            <span className="truncate">{w.word}</span>
            <span className="h-1.5 rounded-full bg-ink/70" style={{ width: `${(w.count / top) * 100}%` }} aria-hidden />
            <span className="text-right text-graphite tabular-nums">{nf.format(w.count)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

function Timer({ timer, close }: Props & { close: () => void }) {
  const { t } = useTranslation();
  const [minutes, setMinutes] = useState(25);
  const { session, left, done, written } = timer;
  const big = (children: ReactNode) => <p className="my-8 text-center text-[56px] leading-none font-light tabular-nums">{children}</p>;
  if (!session)
    return (
      <>
        <p className="max-w-[60ch] text-graphite">{t("writingTools.timer.intro")}</p>
        {big(clock(minutes * 60_000))}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Segmented value={String(minutes)} onChange={(m) => setMinutes(Number(m))} options={["15", "25", "45", "60"].map((m) => ({ value: m, label: t("writingTools.timer.minutes", { count: Number(m) }) }))} />
          <input type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Math.min(240, Math.max(1, Math.round(Number(e.target.value) || 1))))} aria-label={t("writingTools.timer.length")} className={`${field} w-20 tabular-nums`} />
          <button
            type="button"
            onClick={() => {
              timer.start(minutes);
              close();
            }}
            className={strong}
          >
            <Play size={14} aria-hidden />
            {t("writingTools.timer.start")}
          </button>
        </div>
      </>
    );
  return (
    <div className="text-center">
      {big(clock(left))}
      <p role="status" className="text-[15px]">{t(done ? "writingTools.timer.done" : "writingTools.timer.written", { count: written, minutes: session.minutes })}</p>
      <div className="mt-5 flex justify-center gap-2">
        {!done &&
          (session.until === null ? (
            <button type="button" onClick={timer.resume} className={strong}>
              <Play size={14} aria-hidden />
              {t("writingTools.timer.resume")}
            </button>
          ) : (
            <button type="button" onClick={timer.pause} className={strong}>
              <Pause size={14} aria-hidden />
              {t("writingTools.timer.pause")}
            </button>
          ))}
        <button type="button" onClick={timer.stop} className={soft}>
          <Square size={13} aria-hidden />
          {t(done ? "writingTools.timer.again" : "writingTools.timer.stop")}
        </button>
      </div>
    </div>
  );
}
