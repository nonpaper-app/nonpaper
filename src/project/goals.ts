/** Targets and the writing history: how many words the manuscript had at the start and at the end of each day. */
export interface DayWords {
  /** "YYYY-MM-DD", in the writer's own time zone. */
  date: string;
  start: number;
  end: number;
}
export interface Goals {
  /** Words the whole manuscript should reach. */
  words?: number;
  /** The day it should be done, "YYYY-MM-DD". */
  deadline?: string;
  /** Days of the week the writer writes, 0 = Sunday. Absent: every day. */
  days?: number[];
}

export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Today's entry brought up to date; `opened` is the count when the project was opened, the start of a new day's entry. */
export function recordDay(history: DayWords[], today: string, opened: number, now: number): DayWords[] {
  const last = history.at(-1);
  if (last?.date === today) return last.end === now ? history : [...history.slice(0, -1), { ...last, end: now }];
  if (opened === now) return history; // nothing written yet today
  return [...history, { date: today, start: opened, end: now }];
}

/** Words that arrived without being written (an import): today's start moves with them. */
export const shiftDay = (history: DayWords[], today: string, words: number): DayWords[] =>
  history.at(-1)?.date === today ? [...history.slice(0, -1), { ...history.at(-1)!, start: history.at(-1)!.start + words }] : history;

export const writtenOn = (history: DayWords[], date: string) => {
  const d = history.find((x) => x.date === date);
  return d ? Math.max(0, d.end - d.start) : 0;
};

/** Writing days left, today and the deadline included. */
export function daysLeft(goals: Goals, today: string): number {
  if (!goals.deadline || goals.deadline < today) return 0;
  const days = goals.days?.length ? goals.days : [0, 1, 2, 3, 4, 5, 6];
  let n = 0;
  // Noon: a day stays a day through the changes of summer time.
  for (const d = new Date(`${today}T12:00:00`); dayOf(d) <= goals.deadline; d.setDate(d.getDate() + 1)) if (days.includes(d.getDay())) n++;
  return n;
}

/** Words to write each writing day to arrive in time, counting from this morning; null without a target and a deadline. */
export function pace(goals: Goals, startOfDay: number, today: string): number | null {
  if (!goals.words || !goals.deadline) return null;
  const left = Math.max(0, goals.words - startOfDay);
  const days = daysLeft(goals, today);
  return days ? Math.ceil(left / days) : left;
}

/** Consecutive days with words written, up to today (or yesterday, when today is still to be written). */
export function streak(history: DayWords[], today: string): number {
  let n = 0;
  const d = new Date(`${today}T12:00:00`);
  if (!writtenOn(history, today)) d.setDate(d.getDate() - 1);
  for (; writtenOn(history, dayOf(d)) > 0; d.setDate(d.getDate() - 1)) n++;
  return n;
}
