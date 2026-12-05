export const themes = ["editoriale", "scrivania", "minimale", "notturno"] as const;
export type Theme = (typeof themes)[number];

/** Colors and fonts for the previews in the Appearance menu (the active theme lives in CSS variables). */
export const themePreview: Record<Theme, { chrome: string; desk: string; paper: string; ink: string; font: string }> = {
  editoriale: { chrome: "#f1ede4", desk: "#f1ede4", paper: "#fcfaf5", ink: "#1b1a17", font: '"EB Garamond Variable", serif' },
  scrivania: { chrome: "#ebdfc2", desk: "#b68b5e", paper: "#fdfbf4", ink: "#2a2420", font: '"Courier Prime", monospace' },
  minimale: { chrome: "#ffffff", desk: "#ffffff", paper: "#ffffff", ink: "#1d1d1d", font: '"iA Writer Quattro", monospace' },
  notturno: { chrome: "#14171d", desk: "#0f1216", paper: "#1a1e25", ink: "#e8e3d8", font: '"Literata Variable", serif' },
};

const KEY = "nonpaper.theme";

export function loadTheme(): Theme {
  const saved = localStorage.getItem(KEY);
  return (themes as readonly string[]).includes(saved ?? "") ? (saved as Theme) : "editoriale";
}

export const saveTheme = (theme: Theme) => localStorage.setItem(KEY, theme);

/** Puts a theme on the page. `fade` eases the change when the clock switches it, not when the writer clicks. */
export function applyTheme(theme: Theme, fade = false) {
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  if (fade && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("theme-shift");
    window.setTimeout(() => root.classList.remove("theme-shift"), 1600);
  }
  root.dataset.theme = theme;
}

/* ---------- Night on a timer: Notturno in the evening, back to the chosen theme in the morning ---------- */

export interface NightSchedule {
  on: boolean;
  /** "HH:MM", local time. */
  from: string;
  to: string;
}

const NIGHT_KEY = "nonpaper.night";
export const defaultNight: NightSchedule = { on: true, from: "21:00", to: "07:00" };

export function loadNight(): NightSchedule {
  try {
    return { ...defaultNight, ...JSON.parse(localStorage.getItem(NIGHT_KEY) ?? "{}") };
  } catch {
    return defaultNight;
  }
}
export const saveNight = (n: NightSchedule) => localStorage.setItem(NIGHT_KEY, JSON.stringify(n));

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** True between `from` and `to`, also across midnight (21:00 → 07:00). */
export function isNight(n: NightSchedule, now = new Date()) {
  if (!n.on) return false;
  const t = now.getHours() * 60 + now.getMinutes();
  const a = minutes(n.from);
  const b = minutes(n.to);
  if (a === b) return false;
  return a < b ? t >= a && t < b : t >= a || t < b;
}

/** The theme to show now: the chosen one, or Notturno while the night timer runs. */
export const themeNow = (chosen: Theme, n: NightSchedule, now = new Date()): Theme => (isNight(n, now) ? "notturno" : chosen);
