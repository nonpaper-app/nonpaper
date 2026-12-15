import { elements, type Element } from "./elements";
import { flows, scriptFormats, type Flow, type ScriptFormat } from "./formats";

/**
 * The writer's own script formats. Each starts from one of Nonpaper's (which decides how the script is
 * saved as Fountain and how its length is counted) and says, for every element, what it is called, how it
 * looks and where Enter and Tab go. Kept in the project (settings.ownScripts), shared as a file.
 */
export interface OwnElement {
  /** Absent: the name the base format gives it. */
  name?: string;
  /** Indents from each side, as a percentage of the line. */
  left: number;
  right: number;
  align: "left" | "center" | "right";
  upper?: boolean;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** In brackets, which the writer does not type. */
  brackets?: boolean;
  /** Written before it, never typed; # is its number in the scene ("Vignetta #. "). */
  prefix?: string;
  /** Blank lines before it. */
  before: number;
  /** What Enter creates after it. */
  next: Element;
}
export interface OwnScript {
  id: string;
  name: string;
  base: ScriptFormat;
  font: "literata" | "courier";
  /** Each scene starts a page. */
  pages?: boolean;
  /** The elements in use, in the order of the bar and of Tab. */
  order: Element[];
  elements: Partial<Record<Element, OwnElement>>;
  /** What Enter on an empty line turns it into, and what a new scene opens with. */
  empty: Element;
  first: Element;
}

const look = (left: number, right: number, before: number, more: Partial<OwnElement> = {}): Omit<OwnElement, "next"> => ({ left, right, align: "left", before, ...more });
const cue = { upper: true };

/** How each base format looks, as the starting point of one's own. */
const looks: Record<ScriptFormat, Partial<Record<Element, Omit<OwnElement, "next">>>> = {
  film: {
    heading: look(0, 0, 2, { ...cue, bold: true }),
    action: look(0, 0, 1),
    character: look(37, 0, 1, cue),
    parenthetical: look(27, 30, 0, { brackets: true }),
    dialogue: look(17, 21, 0),
    transition: look(0, 0, 1, { ...cue, align: "right" }),
  },
  stage: {
    heading: look(0, 0, 2, { ...cue, bold: true, align: "center" }),
    action: look(12, 0, 1, { italic: true }),
    character: look(0, 0, 1, { ...cue, align: "center" }),
    parenthetical: look(0, 0, 0, { brackets: true, italic: true, align: "center" }),
    dialogue: look(0, 0, 0),
    transition: look(0, 0, 2, { ...cue, align: "center" }),
  },
  monologue: {
    heading: look(0, 0, 2, { bold: true, align: "center" }),
    dialogue: look(0, 0, 1),
    parenthetical: look(0, 0, 1, { brackets: true, italic: true }),
  },
  radio: {
    heading: look(0, 0, 2, { ...cue, bold: true }),
    action: look(0, 0, 1, { ...cue, underline: true }),
    transition: look(0, 0, 1, { ...cue, underline: true }),
    character: look(0, 0, 1, { ...cue, bold: true }),
    parenthetical: look(24, 0, 0, { brackets: true }),
    dialogue: look(24, 0, 0),
  },
  comic: {
    heading: look(0, 0, 0, { ...cue, bold: true }),
    panel: look(0, 0, 2, { prefix: "#. " }),
    character: look(8, 0, 1, { ...cue, bold: true }),
    parenthetical: look(16, 0, 0, { brackets: true }),
    dialogue: look(16, 0, 0),
  },
};

/** The elements a format can use. A panel is only a comic's: elsewhere Fountain has no way to write it. */
export const elementsFor = (base: ScriptFormat): Element[] => elements.filter((e) => e !== "panel" || base === "comic");

export const defaultElement = (base: ScriptFormat, e: Element): OwnElement => {
  const flow = flows[base];
  return { ...(looks[base][e] ?? look(0, 0, 1)), next: flow.next[e] ?? flow.empty };
};

export function startOwn(base: ScriptFormat, name: string, id = `own-${Date.now().toString(36)}`): OwnScript {
  const flow = flows[base];
  return {
    id,
    name,
    base,
    font: base === "stage" || base === "monologue" ? "literata" : "courier",
    ...(base === "comic" && { pages: true }),
    order: [...flow.elements],
    elements: Object.fromEntries(flow.elements.map((e) => [e, defaultElement(base, e)])),
    empty: flow.empty,
    first: flow.first,
  };
}

export function ownFlow(s: OwnScript): Flow {
  return {
    elements: s.order,
    next: Object.fromEntries(s.order.map((e) => [e, s.elements[e]!.next])),
    empty: s.empty,
    tab: s.order,
    first: s.first,
  };
}

/** The flow in use: the writer's own format, or one of Nonpaper's. */
export const flowOf = (format: ScriptFormat, own?: OwnScript | null): Flow => (own ? ownFlow(own) : flows[format]);

/** Turning an element on or off leaves no Enter that leads to one that is gone. */
export function withElements(s: OwnScript, order: Element[]): OwnScript {
  if (!order.length) return s;
  const safe = (e: Element) => (order.includes(e) ? e : order[0]);
  return {
    ...s,
    order,
    elements: Object.fromEntries(order.map((e) => { const x = s.elements[e] ?? defaultElement(s.base, e); return [e, { ...x, next: safe(x.next) }]; })),
    empty: safe(s.empty),
    first: safe(s.first),
  };
}

const css = (s: string) => `"${s.replace(/[\\"]/g, "\\$&").replace(/[\n\r\f<]/g, " ")}"`;

/** The page's style sheet for a format of the writer's. */
export function ownCss(s: OwnScript): string {
  const page = ".manuscript.screenplay.script-own .ProseMirror";
  const rules = [
    `${page}{font-family:${s.font === "literata" ? "var(--font-book)" : '"Courier Prime","Courier New",monospace'};line-height:${s.font === "literata" ? 1.5 : 1.25};counter-reset:${s.order.map((e) => `own-${e}`).join(" ")}}`,
  ];
  for (const e of s.order) {
    const x = s.elements[e]!;
    const at = `${page} p.sp-${e}`;
    rules.push(
      `${at}{margin:${x.before * 1.25}em ${x.right}% 0 ${x.left}% !important;max-width:none;padding:0;border:0;text-align:${x.align};text-transform:${x.upper ? "uppercase" : "none"};font-weight:${x.bold ? 700 : 400};font-style:${x.italic ? "italic" : "normal"};text-decoration-line:${x.underline ? "underline" : "none"};counter-increment:own-${e}}`,
      `${at}:first-child{margin-top:0 !important}`,
    );
    const open = [...(x.prefix ?? "").split("#").flatMap((part, i) => [...(i ? [`counter(own-${e})`] : []), ...(part ? [css(part)] : [])]), ...(x.brackets ? ['"("'] : [])];
    rules.push(`${at}::before{content:${open.length ? open.join(" ") : "none"} !important;color:inherit;opacity:1}`, `${at}::after{content:${x.brackets ? '")"' : "none"}}`);
  }
  return rules.join("\n");
}

/* ---------- As a file ---------- */

const MARK = "nonpaper-script";
export const ownFile = (s: OwnScript) => JSON.stringify({ type: MARK, version: 1, ...s }, null, 2);

const num = (v: unknown, max: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : fallback);
const str = (v: unknown, max: number) => (typeof v === "string" && v ? v.slice(0, max) : undefined);

/** A format from a file or from a project: whatever is missing or wrong takes the base's value. Null when it is not one. */
export function readOwn(input: unknown, newId = false): OwnScript | null {
  let j: Record<string, unknown>;
  try {
    j = (typeof input === "string" ? JSON.parse(input) : input) as Record<string, unknown>;
    if (typeof input === "string" && (j.type !== MARK || j.version !== 1)) return null;
  } catch {
    return null;
  }
  const base = j?.base as ScriptFormat;
  if (!j || !scriptFormats.includes(base) || !str(j.name, 60)) return null;
  const allowed = elementsFor(base);
  const start = startOwn(base, str(j.name, 60)!, newId ? undefined : str(j.id, 60));
  const order = [...new Set((Array.isArray(j.order) ? j.order : start.order) as Element[])].filter((e) => allowed.includes(e));
  if (!order.length) return null;
  const pick = (v: unknown, fallback: Element) => (order.includes(v as Element) ? (v as Element) : order.includes(fallback) ? fallback : order[0]);
  const given = (j.elements ?? {}) as Partial<Record<Element, Record<string, unknown>>>;
  return {
    ...start,
    font: j.font === "literata" || j.font === "courier" ? j.font : start.font,
    pages: j.pages === undefined ? start.pages : j.pages === true,
    order,
    empty: pick(j.empty, start.empty),
    first: pick(j.first, start.first),
    elements: Object.fromEntries(
      order.map((e) => {
        const d = defaultElement(base, e);
        const g = given[e];
        if (!g) return [e, { ...d, next: pick(d.next, start.empty) }];
        const x: OwnElement = {
          name: str(g.name, 40),
          left: num(g.left, 80, d.left),
          right: num(g.right, 80, d.right),
          align: ["left", "center", "right"].includes(g.align as string) ? (g.align as OwnElement["align"]) : d.align,
          upper: g.upper === true,
          bold: g.bold === true,
          italic: g.italic === true,
          underline: g.underline === true,
          brackets: g.brackets === true,
          prefix: str(g.prefix, 40),
          before: num(g.before, 6, d.before),
          next: pick(g.next, d.next),
        };
        // At least a fifth of the line stays for the words.
        if (x.left + x.right > 80) x.right = 80 - x.left;
        return [e, x];
      }),
    ),
  };
}

export const ownIn = (s: { ownScripts?: OwnScript[]; ownScript?: string }): OwnScript | undefined => {
  const found = s.ownScripts?.find((x) => x.id === s.ownScript);
  return (found && readOwn(found)) ?? undefined;
};
