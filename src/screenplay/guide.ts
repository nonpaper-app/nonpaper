import i18n from "i18next";
import type { ScriptTone } from "./formats";

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

/**
 * The note a new monologue project starts with: questions for the author to answer, by tone.
 * Questions only: not a line of it is meant for the text.
 */
export function scriptGuide(tone: ScriptTone, lng: string): { title: string; html: string } {
  const t = i18n.getFixedT(lng);
  const parts = t(`scriptGuide.${tone}.parts`, { returnObjects: true }) as { title: string; ask: string[] }[];
  return {
    title: t(`scriptGuide.${tone}.title`),
    html:
      `<p><em>${esc(t("scriptGuide.intro"))}</em></p>` +
      parts.map((p) => `<h3>${esc(p.title)}</h3><ul>${p.ask.map((q) => `<li><p>${esc(q)}</p></li>`).join("")}</ul>`).join(""),
  };
}
