import type { Element } from "./elements";

/**
 * The kinds of script a "screenplay" project can hold. They share the elements of elements.ts; what changes
 * is which ones are offered, what they are called, where Enter goes and how the page looks, on screen and
 * on export (src/export/scriptLayout.ts).
 */
export const scriptFormats = ["film", "stage", "monologue", "radio", "comic"] as const;
export type ScriptFormat = (typeof scriptFormats)[number];
export type ScriptTone = "dramatic" | "comic";

/** What the writer chooses from: the formats, with the monologue in its two tones. */
export interface ScriptKind {
  format: ScriptFormat;
  tone?: ScriptTone;
}
export const scriptKinds: ScriptKind[] = [
  { format: "film" },
  { format: "stage" },
  { format: "monologue", tone: "dramatic" },
  { format: "monologue", tone: "comic" },
  { format: "radio" },
  { format: "comic" },
];
/** Key of a kind in the translations ("monologueComic"). */
export const kindKey = (k: ScriptKind) => (k.format === "monologue" ? (k.tone === "comic" ? "monologueComic" : "monologueDramatic") : k.format);

export interface Flow {
  /** The elements offered, in the order of the bar. */
  elements: Element[];
  /** What Enter creates after each element. */
  next: Partial<Record<Element, Element>>;
  /** What Enter on an empty element turns it into. */
  empty: Element;
  /** The order Tab walks through. */
  tab: Element[];
  /** What a new scene opens with. */
  first: Element;
}

export const flows: Record<ScriptFormat, Flow> = {
  film: {
    elements: ["heading", "action", "character", "parenthetical", "dialogue", "transition"],
    next: { heading: "action", action: "action", character: "dialogue", parenthetical: "dialogue", dialogue: "action", transition: "heading" },
    empty: "action",
    tab: ["action", "character", "dialogue", "parenthetical", "transition", "heading"],
    first: "heading",
  },
  // On stage lines follow lines: after a speech comes the next name; a second Enter makes it a stage direction.
  stage: {
    elements: ["heading", "action", "character", "parenthetical", "dialogue", "transition"],
    next: { heading: "action", action: "character", character: "dialogue", parenthetical: "dialogue", dialogue: "character", transition: "heading" },
    empty: "action",
    tab: ["character", "dialogue", "parenthetical", "action", "transition", "heading"],
    first: "heading",
  },
  // One voice: no names. The text, and directions in brackets on their own line.
  monologue: {
    elements: ["heading", "dialogue", "parenthetical"],
    next: { heading: "dialogue", dialogue: "dialogue", parenthetical: "dialogue" },
    empty: "dialogue",
    tab: ["dialogue", "parenthetical", "heading"],
    first: "dialogue",
  },
  // "action" is a sound cue, "transition" a music cue.
  radio: {
    elements: ["heading", "action", "transition", "character", "parenthetical", "dialogue"],
    next: { heading: "action", action: "character", character: "dialogue", parenthetical: "dialogue", dialogue: "character", transition: "character" },
    empty: "action",
    tab: ["character", "dialogue", "parenthetical", "action", "transition", "heading"],
    first: "heading",
  },
  // A scene of the binder is a comic page: panels, and in each its balloons, captions and effects.
  comic: {
    elements: ["heading", "panel", "character", "parenthetical", "dialogue"],
    next: { heading: "panel", panel: "character", action: "panel", character: "dialogue", parenthetical: "dialogue", dialogue: "character" },
    empty: "panel",
    tab: ["panel", "character", "dialogue", "parenthetical", "heading"],
    first: "heading",
  },
};

/** The text of a new, empty scene. */
export const blankScene = (f: ScriptFormat | Flow = "film") => `<p data-sp="${(typeof f === "string" ? flows[f] : f).first}"></p>`;

const textsOf = (html: string, el: Element) =>
  [...html.matchAll(new RegExp(`<p[^>]*data-sp="${el}"[^>]*>([\\s\\S]*?)</p>`, "g"))].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, " ").trim());

/** Minutes the spoken words last on stage or on air: about 130 words a minute, and two seconds for each direction. */
export function spokenMinutes(html: string): number {
  const words = textsOf(html, "dialogue").reduce((n, s) => n + s.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length, 0);
  return words / 130 + (textsOf(html, "parenthetical").filter(Boolean).length * 2) / 60;
}

export const panelCount = (html: string) => textsOf(html, "panel").length;
