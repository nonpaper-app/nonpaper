import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { dayOf, daysLeft, pace, streak, writtenOn, type DayWords, type Goals } from "../project/goals";
import { Bar } from "./Inspector";

interface Props {
  onClose: () => void;
  goals: Goals;
  onGoals: (g: Goals) => void;
  dailyGoal: number;
  onDailyGoal: (n: number) => void;
  history: DayWords[];
  words: number;
  /** Words written today. */
  written: number;
  /** Characters with spaces, scenes written and scenes in all. */
  stats: { chars: number; scenes: number; started: number };
}

const DAYS = 30;

/** Targets for the manuscript and the day, the pace to arrive on time, and what was written lately. */
export function GoalsDialog({ onClose, goals, onGoals, dailyGoal, onDailyGoal, history, words, written, stats }: Props) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const nf = new Intl.NumberFormat(i18n.language);
  const today = dayOf(new Date());
  const perDay = pace(goals, words - written, today);
  const left = daysLeft(goals, today);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - (DAYS - 1 - i));
    const date = dayOf(d);
    return { date, label: d.toLocaleDateString(i18n.language, { day: "numeric", month: "long" }), words: writtenOn(history, date) };
  });
  const top = Math.max(dailyGoal, 1, ...days.map((d) => d.words));
  const active = days.filter((d) => d.words);
  const average = active.length ? Math.round(active.reduce((n, d) => n + d.words, 0) / active.length) : 0;
  const weekday = (n: number) => new Date(2026, 0, 4 + n).toLocaleDateString(i18n.language, { weekday: "short" }); // 4 January 2026 is a Sunday
  const chosen = goals.days?.length ? goals.days : [0, 1, 2, 3, 4, 5, 6];
  const number = "w-28 rounded-md border border-rule bg-transparent px-2 py-1 tabular-nums focus:border-ink focus:outline-none";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-labelledby="goals-title"
      className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-xl bg-paper p-0 text-[13.5px] text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_60px_-30px_rgb(0_0_0/0.5)] backdrop:bg-ink/25"
    >
      <div className="max-h-[88vh] overflow-y-auto p-6">
        <div className="mb-5 flex items-start">
          <h2 id="goals-title" className="flex-1 text-[20px] font-medium">
            {t("goals.title")}
          </h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label={t("goals.close")} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
            <X size={17} aria-hidden />
          </button>
        </div>

        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <Field label={t("goals.project")}>
            <input type="number" min={0} step={1000} value={goals.words ?? ""} aria-label={t("goals.project")} onChange={(e) => onGoals({ ...goals, words: Math.max(0, Math.round(Number(e.target.value))) || undefined })} className={number} />
            <p className="mt-1.5 text-graphite">
              {goals.words ? t("goals.projectDone", { done: nf.format(words), goal: nf.format(goals.words), percent: Math.floor((words / goals.words) * 100) }) : t("goals.projectNone", { done: nf.format(words) })}
            </p>
            {!!goals.words && <Bar value={words / goals.words} />}
          </Field>
          <Field label={t("goals.day")}>
            <input type="number" min={0} step={100} value={dailyGoal || ""} aria-label={t("goals.day")} onChange={(e) => onDailyGoal(Math.max(0, Math.round(Number(e.target.value))))} className={number} />
            <p className="mt-1.5 text-graphite">{t("goals.dayDone", { count: written, n: nf.format(written) })}</p>
            {!!dailyGoal && <Bar value={written / dailyGoal} />}
          </Field>
          <Field label={t("goals.deadline")}>
            <input type="date" value={goals.deadline ?? ""} aria-label={t("goals.deadline")} onChange={(e) => onGoals({ ...goals, deadline: e.target.value || undefined })} className={`${number} w-40`} />
            {goals.deadline && (
              <p className="mt-1.5 text-graphite">
                {goals.deadline < today ? t("goals.late") : t("goals.daysLeft", { count: left })}
                {perDay !== null && goals.deadline >= today && `, ${t("goals.pace", { count: perDay, n: nf.format(perDay) })}`}
              </p>
            )}
            {perDay !== null && perDay !== dailyGoal && perDay > 0 && goals.deadline! >= today && (
              <button type="button" onClick={() => onDailyGoal(perDay)} className="mt-1 underline underline-offset-2">
                {t("goals.usePace")}
              </button>
            )}
          </Field>
          <Field label={t("goals.days")}>
            <div className="flex flex-wrap gap-1">
              {[1, 2, 3, 4, 5, 6, 0].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={chosen.includes(n)}
                  onClick={() => {
                    const next = chosen.includes(n) ? chosen.filter((x) => x !== n) : [...chosen, n];
                    if (next.length) onGoals({ ...goals, days: next.length === 7 ? undefined : next });
                  }}
                  className="rounded-md px-2 py-1 text-[12.5px] text-graphite shadow-[0_0_0_1px_var(--color-rule)] aria-pressed:bg-ink aria-pressed:text-paper"
                >
                  {weekday(n)}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <h3 className="mt-7 mb-2 font-medium">{t("goals.history")}</h3>
        <div className="relative flex h-28 items-end gap-[3px] border-b border-rule" role="img" aria-label={t("goals.historyAlt", { count: active.length, average: nf.format(average) })}>
          {dailyGoal > 0 && <span className="absolute inset-x-0 border-t border-dashed border-graphite/50" style={{ bottom: `${(dailyGoal / top) * 100}%` }} aria-hidden />}
          {days.map((d) => (
            <span key={d.date} className="group flex h-full flex-1 items-end" title={t("goals.historyDay", { date: d.label, count: d.words, n: nf.format(d.words) })}>
              <span className="w-full rounded-t-[2px] bg-ink/75 group-hover:bg-ink" style={{ height: d.words ? `max(2px, ${(d.words / top) * 100}%)` : 0 }} />
            </span>
          ))}
        </div>
        <p className="mt-1 flex justify-between text-[12px] text-graphite">
          <span>{days[0].label}</span>
          <span>{t("goals.today")}</span>
        </p>

        <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-1.5 sm:grid-cols-3 [&_dd]:tabular-nums [&_dt]:text-graphite">
          {(
            [
              ["average", nf.format(average)],
              ["streak", nf.format(streak(history, today))],
              ["scenes", `${nf.format(stats.started)} / ${nf.format(stats.scenes)}`],
              ["chars", nf.format(stats.chars)],
              ["cartelle", nf.format(Math.ceil(stats.chars / 1800))],
              ["reading", t("goals.minutes", { count: Math.ceil(words / 230) })],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt>{t(`goals.stats.${k}`)}</dt>
              <dd className="text-[16px]">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[12px] font-semibold text-graphite">{label}</p>
      {children}
    </div>
  );
}
