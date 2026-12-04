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

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(KEY, theme);
}
