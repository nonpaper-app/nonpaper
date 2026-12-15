/**
 * A publication's house style: how it writes quotation marks, dashes and accents, the spellings it prefers,
 * the words it avoids, the length it asks for. The check is plain rules, no AI, and only ever proposes.
 */
export interface HouseRule {
  id: string;
  /** The form to find: words as written, not a regular expression. */
  find: string;
  /** What the publication writes instead; empty: a word to avoid, pointed out without a correction. */
  replace: string;
  note?: string;
  matchCase?: boolean;
}
export const quoteStyles = ["«»", "“”", '""'] as const;
export const dashStyles = ["–", "—"] as const;
export const ellipsisStyles = ["…", "..."] as const;
export interface HouseStyle {
  name: string;
  quotes?: (typeof quoteStyles)[number];
  dash?: (typeof dashStyles)[number];
  ellipsis?: (typeof ellipsisStyles)[number];
  /** Italian accents and apostrophes: perché, né, È, po', qual è. */
  accents?: boolean;
  /** Italian "ed", "ad" only before the same vowel. */
  euphonicD?: boolean;
  /** Double spaces, spaces before punctuation. */
  spaces?: boolean;
  /** Characters with spaces a piece may have. */
  maxChars?: number;
  /** Runs by itself when a text is opened in revision. */
  auto?: boolean;
  rules: HouseRule[];
}
export const emptyHouse: HouseStyle = { name: "", spaces: true, rules: [] };

export type HouseReason = "quotes" | "dash" | "ellipsis" | "accents" | "euphonicD" | "spaces" | "rule" | "avoid";
export interface HouseFinding {
  start: number;
  end: number;
  replacement?: string;
  reason: HouseReason;
  note?: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
/** The replacement with the capitals of what it replaces: "Email" gives "Mail", "EMAIL" gives "MAIL". */
const likeCase = (found: string, to: string) =>
  found.length > 1 && found === found.toLocaleUpperCase() && found !== found.toLocaleLowerCase()
    ? to.toLocaleUpperCase()
    : found.charAt(0) !== found.charAt(0).toLocaleLowerCase()
      ? capital(to)
      : to;

const L = "\\p{L}\\p{N}";
const ACCENTS: [RegExp, (m: string) => string][] = [
  // perchè, poichè, finchè, affinchè, benchè, anzichè, nonchè, cosicchè, giacchè: closed e.
  [new RegExp(`(?<![${L}])(?:per|poi|fin|affin|ben|anzi|non|cosic|giac|sic|purc?|perciocc|dacc|allorc|nient'altro )ch[è](?![${L}])`, "giu"), (m) => m.slice(0, -1) + (m.at(-1) === "È" ? "É" : "é")],
  [new RegExp(`(?<![${L}])nè(?![${L}])`, "giu"), (m) => m[0] + "é"],
  [new RegExp(`(?<![${L}])sè(?![${L}])`, "giu"), (m) => m[0] + "é"],
  [new RegExp(`(?<![${L}])E['’](?=\\s)`, "gu"), () => "È"],
  [new RegExp(`(?<![${L}])e['’](?=\\s)`, "gu"), () => "è"],
  [new RegExp(`(?<![${L}])p[oò]['’]?(?![${L}'’])`, "giu"), (m) => (/[òÒ]/.test(m) ? `${m[0]}o'` : m)],
  [new RegExp(`(?<![${L}])qual['’]è(?![${L}])`, "giu"), (m) => `${m.slice(0, 4)} è`],
  [
    new RegExp(`(?<![${L}])(?:piu|cosi|puo|gia|cioe|perche|citta|liberta|universita|sara|verra|lunedi|martedi|mercoledi|giovedi|venerdi)['’](?![${L}])`, "giu"),
    (m) => {
      const w = m.slice(0, -1);
      return w.slice(0, -1) + (/^perche$/i.test(w) ? "é" : ({ a: "à", e: "è", i: "ì", o: "ò", u: "ù" } as Record<string, string>)[w.at(-1)!.toLowerCase()]);
    },
  ],
];
const KEEP_D = /^(ad|ed)\s+(esempio|eccezione|honorem|hoc|libitum|interim|un tratto)/i;

/** Every departure from the house style, in order, none over another. */
export function checkHouse(text: string, style: HouseStyle): HouseFinding[] {
  const out: HouseFinding[] = [];
  const add = (start: number, end: number, reason: HouseReason, replacement?: string, note?: string) => {
    if (replacement !== text.slice(start, end)) out.push({ start, end, reason, ...(replacement !== undefined && { replacement }), ...(note && { note }) });
  };

  // The publication's own rules come first: where two findings meet, they win.
  for (const r of style.rules) {
    const find = r.find.trim();
    if (!find) continue;
    const edge = (c: string | undefined, side: string) => (c && new RegExp(`[${L}]`, "u").test(c) ? side : "");
    const re = new RegExp(`${edge(find[0], `(?<![${L}])`)}${escape(find).replace(/\s+/g, "\\s+").replace(/['’]/g, "['’]")}${edge(find.at(-1), `(?![${L}])`)}`, r.matchCase ? "gu" : "giu");
    for (const m of text.matchAll(re)) {
      const to = r.replace.trim();
      if (!to) add(m.index, m.index + m[0].length, "avoid", undefined, r.note);
      else add(m.index, m.index + m[0].length, "rule", r.matchCase ? to : likeCase(m[0], to), r.note);
    }
  }
  if (style.accents) for (const [re, fix] of ACCENTS) for (const m of text.matchAll(re)) add(m.index, m.index + m[0].length, "accents", fix(m[0]));
  if (style.euphonicD)
    for (const m of text.matchAll(new RegExp(`(?<![${L}])([ae])d(?=\\s+([\\p{L}]))`, "giu")))
      if (m[2].normalize("NFD")[0].toLowerCase() !== m[1].toLowerCase() && !KEEP_D.test(text.slice(m.index, m.index + 24))) add(m.index, m.index + m[0].length, "euphonicD", m[1]);
  if (style.quotes) {
    const [open, close] = [...style.quotes];
    for (const m of text.matchAll(/[«»“”„"]/g)) {
      const before = text[m.index - 1];
      const opens = "«„".includes(m[0]) || (m[0] !== "»" && (!before || /[\s([{'’–—-]/.test(before)));
      add(m.index, m.index + 1, "quotes", opens ? open : close);
    }
  }
  if (style.dash) {
    const other = style.dash === "–" ? "—" : "–";
    // Dashes between words; a dash inside a word or a number range is not a parenthesis.
    for (const m of text.matchAll(new RegExp(`(?<=\\s|^)(?:${other}|--?)(?=\\s)|${other}`, "gmu"))) if (!/\d/.test(text[m.index - 1] ?? "")) add(m.index, m.index + m[0].length, "dash", style.dash);
  }
  if (style.ellipsis) for (const m of text.matchAll(/…|\.{2,}/g)) add(m.index, m.index + m[0].length, "ellipsis", style.ellipsis);
  if (style.spaces) {
    for (const m of text.matchAll(/(?<=\S) {2,}(?=\S)/g)) add(m.index, m.index + m[0].length, "spaces", " ");
    // The word goes along, so the proposal can be seen.
    for (const m of text.matchAll(new RegExp(`([${L}]+) +([,.;:!?])(?!\\.)(?=\\s|$|["»”])`, "gmu"))) add(m.index, m.index + m[0].length, "spaces", m[1] + m[2]);
  }

  const taken: HouseFinding[] = [];
  for (const f of out) if (!taken.some((x) => f.start < x.end && x.start < f.end)) taken.push(f);
  return taken.sort((a, b) => a.start - b.start);
}

/** Reads a house style file written by `houseFile`; null when it is something else. */
export function readHouse(json: string): HouseStyle | null {
  try {
    const d = JSON.parse(json) as { nonpaperHouseStyle?: number; style?: Record<string, unknown> };
    const s = d.style;
    if (d.nonpaperHouseStyle !== 1 || !s || !Array.isArray(s.rules)) return null;
    const one = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);
    const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 500) : "");
    return {
      name: text(s.name),
      quotes: one(s.quotes, quoteStyles),
      dash: one(s.dash, dashStyles),
      ellipsis: one(s.ellipsis, ellipsisStyles),
      accents: s.accents === true,
      euphonicD: s.euphonicD === true,
      spaces: s.spaces === true,
      auto: s.auto === true,
      maxChars: typeof s.maxChars === "number" && s.maxChars > 0 ? Math.round(s.maxChars) : undefined,
      rules: (s.rules as Record<string, unknown>[])
        .filter((r) => r && text(r.find))
        .slice(0, 5000)
        .map((r, i) => ({ id: `rule-${i + 1}`, find: text(r.find), replace: text(r.replace), ...(text(r.note) && { note: text(r.note) }), ...(r.matchCase === true && { matchCase: true }) })),
    };
  } catch {
    return null;
  }
}
export const houseFile = (style: HouseStyle) => JSON.stringify({ nonpaperHouseStyle: 1, style }, null, 2);

const KEY = "nonpaper-house";
/** The house style new projects start with, on this computer. */
export const defaultHouse = (): HouseStyle | undefined => readHouse(localStorage.getItem(KEY) ?? "") ?? undefined;
export const setDefaultHouse = (s?: HouseStyle) => (s ? localStorage.setItem(KEY, houseFile(s)) : localStorage.removeItem(KEY));
