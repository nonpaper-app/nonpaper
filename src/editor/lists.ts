import { Extension, type Editor } from "@tiptap/core";

/**
 * The marks a list can have, as in Word and Scrivener: six signs for bulleted lists,
 * numbers, letters and Roman numerals (with a full stop or a bracket) for ordered ones.
 * Bulleted lists keep theirs in `data-marker`, ordered ones in the HTML `type` plus `data-suffix`.
 */
export const BULLET_MARKERS = ["disc", "circle", "diamond", "square", "dash", "check"] as const;
export const ORDERED_MARKERS = ["1.", "1)", "A.", "a.", "a)", "I.", "i."] as const;
export type BulletMarker = (typeof BULLET_MARKERS)[number];
export type OrderedMarker = (typeof ORDERED_MARKERS)[number];
export type ListMarker = BulletMarker | OrderedMarker;

export const BULLET_GLYPH: Record<BulletMarker, string> = { disc: "•", circle: "◦", diamond: "◊", square: "▪", dash: "–", check: "✓" };

export const isOrdered = (m: ListMarker): m is OrderedMarker => (ORDERED_MARKERS as readonly string[]).includes(m);

function letters(n: number) {
  let s = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + ((k - 1) % 26)) + s;
  return s || "a";
}
function roman(n: number) {
  const table: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let s = "";
  for (const [v, r] of table) for (; n >= v; n -= v) s += r;
  return s;
}
/** The number of an item as the marker writes it: 3 with "a)" is "c)". */
export function counterText(marker: OrderedMarker, n: number) {
  const [kind, suffix] = marker;
  const body = kind === "a" ? letters(n) : kind === "A" ? letters(n).toUpperCase() : kind === "i" ? roman(n) : kind === "I" ? roman(n).toUpperCase() : String(n);
  return body + suffix;
}

/** The marker of a list element, from what the editor writes. */
export function markerOf(list: { tagName: string; getAttribute(name: string): string | null }): ListMarker {
  if (list.tagName.toUpperCase() === "UL") {
    const m = list.getAttribute("data-marker");
    return (BULLET_MARKERS as readonly string[]).includes(m ?? "") ? (m as BulletMarker) : "disc";
  }
  const type = list.getAttribute("type");
  const kind = type && "aAiI".includes(type) ? type : "1";
  const m = `${kind}${list.getAttribute("data-suffix") === ")" ? ")" : "."}`;
  return (ORDERED_MARKERS as readonly string[]).includes(m) ? (m as OrderedMarker) : `${kind}.` as OrderedMarker;
}

export const ListMarkers = Extension.create({
  name: "listMarkers",
  addGlobalAttributes() {
    return [
      {
        types: ["bulletList"],
        attributes: {
          marker: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-marker"),
            renderHTML: (a) => (a.marker ? { "data-marker": a.marker } : {}),
          },
        },
      },
      {
        types: ["orderedList"],
        attributes: {
          suffix: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-suffix"),
            renderHTML: (a) => (a.suffix ? { "data-suffix": a.suffix } : {}),
          },
        },
      },
    ];
  },
});

/** The marker of the list the cursor is in, or null outside lists. */
export function listMarkerAt(editor: Editor): ListMarker | null {
  // The innermost list wins: walk up from the cursor.
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    if (n.type.name === "bulletList") return (n.attrs.marker as BulletMarker | null) ?? "disc";
    if (n.type.name === "orderedList") {
      const kind = n.attrs.type && "aAiI".includes(n.attrs.type) ? n.attrs.type : "1";
      return `${kind}${n.attrs.suffix === ")" ? ")" : "."}` as OrderedMarker;
    }
  }
  return null;
}

/** Turns the paragraphs into a list with this marker, changes the marker, or (null) ends the list. */
export function setListMarker(editor: Editor, marker: ListMarker | null) {
  const now = listMarkerAt(editor);
  const c = editor.chain().focus();
  if (!marker) {
    if (now) (isOrdered(now) ? c.toggleOrderedList() : c.toggleBulletList()).run();
    return;
  }
  if (isOrdered(marker)) {
    if (!now || !isOrdered(now)) c.toggleOrderedList();
    const kind = marker[0];
    c.updateAttributes("orderedList", { type: kind === "1" ? null : kind, suffix: marker[1] === ")" ? ")" : null }).run();
  } else {
    if (!now || isOrdered(now)) c.toggleBulletList();
    c.updateAttributes("bulletList", { marker: marker === "disc" ? null : marker }).run();
  }
}
