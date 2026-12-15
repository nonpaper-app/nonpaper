import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { editorPrefs } from "./prefs";

/**
 * The text shown as pages while writing. The sheet is measured and cut where a page of the same
 * proportions as the book's would end, between two lines. It is an approximation: the screen's type,
 * hyphenation and notes are not the printed ones, so the exported PDF may break a few lines before or after.
 * Nothing is written in the document: the gaps are decorations.
 */

/** Height over width of a layout's text block; without a layout, an A4 page with 2.5 cm margins. */
export function pageRatio(l?: { page: { width: number; height: number }; margins: { top: number; bottom: number; inner: number; outer: number } }): number {
  const w = l ? l.page.width - l.margins.inner - l.margins.outer : 160;
  const h = l ? l.page.height - l.margins.top - l.margins.bottom : 247;
  return w > 0 && h > 0 ? Math.min(3, Math.max(0.5, h / w)) : 1.54;
}

/** Something that takes room on the page, in order: pixels from the top of the text. */
export interface Piece {
  pos: number;
  top: number;
  bottom: number;
  /** Starts a new page. */
  forced?: boolean;
  /** The first line whose bottom is past `y`; null when the piece cannot be cut. */
  cut?: (y: number) => { pos: number; top: number } | null;
}
export interface PageBreak {
  pos: number;
  /** Empty room left at the foot of the page that ends here. */
  room: number;
}

/** Where the pages end. `first`: the height left on the first page, under the title. */
export function paginate(pieces: Piece[], height: number, first = height): PageBreak[] {
  const out: PageBreak[] = [];
  let start = 0;
  let limit = first;
  const turn = (pos: number, top: number) => {
    out.push({ pos, room: Math.max(0, limit - top) });
    start = top;
    limit = top + height;
  };
  for (const p of pieces) {
    if (p.forced && p.top > 0) turn(p.pos, p.top);
    while (p.bottom > limit + 1) {
      const line = p.cut?.(limit) ?? { pos: p.pos, top: p.top };
      if (line.top > start + 1) turn(line.pos, line.top);
      else {
        // Taller than a page and in one piece (a picture, a table): it runs over.
        limit = p.bottom;
        break;
      }
    }
  }
  return out;
}

const key = new PluginKey<DecorationSet>("pageView");
const MARGIN = 56;
const BAND = 18;

function measure(view: EditorView, ratio: number): PageBreak[] {
  const dom = view.dom as HTMLElement;
  const box = dom.getBoundingClientRect();
  const sheet = dom.closest(".sheet")?.getBoundingClientRect();
  const height = box.width * ratio;
  const used = sheet ? Math.max(0, box.top - sheet.top - MARGIN) : 0;
  const pieces: Piece[] = [];
  view.state.doc.descendants((node, pos, parent) => {
    const whole = node.isTextblock || node.type.name === "table" || (node.isAtom && node.isBlock);
    if (!whole) return true;
    const el = view.nodeDOM(pos);
    if (!(el instanceof HTMLElement)) return false;
    const r = el.getBoundingClientRect();
    const top = r.top - box.top;
    pieces.push({
      pos,
      top,
      bottom: r.bottom - box.top,
      forced: !!node.attrs.pageBreak && parent === view.state.doc,
      ...(node.isTextblock && {
        cut: (y: number) => {
          // Lines go down with the position: the first one past the limit is found by halves.
          let a = pos + 1;
          let b = pos + 1 + node.content.size;
          const at = (p: number) => view.coordsAtPos(p, 1);
          while (a < b) {
            const m = (a + b) >> 1;
            if (at(m).bottom - box.top > y) b = m;
            else a = m + 1;
          }
          return a <= pos + 1 ? { pos, top } : { pos: a, top: at(a).top - box.top };
        },
      }),
    });
    return false;
  });
  return paginate(pieces, height, Math.max(height * 0.3, height - used));
}

/** The space between two pages, as wide as the sheet. */
function gap(view: EditorView, room: number, page: number) {
  const el = document.createElement("span");
  el.className = "np-page-gap";
  el.contentEditable = "false";
  el.setAttribute("aria-hidden", "true");
  el.style.height = `${Math.round(room) + MARGIN * 2 + BAND}px`;
  const band = document.createElement("span");
  band.style.top = `${Math.round(room) + MARGIN}px`;
  band.style.height = `${BAND}px`;
  const number = document.createElement("span");
  number.className = "np-page-number";
  number.style.top = `${Math.round(room) + MARGIN - 34}px`;
  number.textContent = String(page);
  el.append(number, band);
  // Quotations and lists are narrower than the page: the band still goes from edge to edge.
  requestAnimationFrame(() => {
    if (!el.isConnected) return;
    const sheet = (view.dom.closest(".sheet") ?? view.dom).getBoundingClientRect();
    const own = el.getBoundingClientRect();
    band.style.left = `${sheet.left - own.left}px`;
    band.style.width = `${sheet.width}px`;
  });
  return el;
}

/** `ratio`: height over width of the printed text block. */
export const pageViewPlugin = (ratio: () => number) =>
  new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, set) => (tr.getMeta(key) as DecorationSet | undefined) ?? set.map(tr.mapping, tr.doc),
    },
    props: { decorations: (state) => key.getState(state) },
    view: (view) => {
      let timer = 0;
      let last = "";
      const show = (breaks: PageBreak[]) => {
        const sign = breaks.map((b) => `${b.pos}:${Math.round(b.room)}`).join();
        const shown = key.getState(view.state)!;
        if (sign === last && shown.find().length === breaks.length) return;
        last = sign;
        const set = DecorationSet.create(
          view.state.doc,
          breaks.map((b, i) => Decoration.widget(b.pos, () => gap(view, b.room, i + 1), { side: -1, key: `${i}:${Math.round(b.room)}`, ignoreSelection: true })),
        );
        view.dispatch(view.state.tr.setMeta(key, set).setMeta("addToHistory", false));
      };
      const run = () => {
        if (view.isDestroyed) return;
        if (!editorPrefs.get().pages) return show([]);
        // Not while an accent is being composed, nor where the page is hidden.
        if (view.composing) return later();
        const host = view.dom.parentElement;
        if (!host || !(view.dom as HTMLElement).offsetWidth) return;
        // Measured without the gaps, all before the next frame: the eye sees nothing, the scroll stays.
        let scroller: HTMLElement | null = host;
        while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
        const at = scroller?.scrollTop ?? 0;
        host.classList.add("np-measuring");
        let breaks: PageBreak[] = [];
        try {
          breaks = measure(view, ratio());
        } finally {
          host.classList.remove("np-measuring");
          if (scroller) scroller.scrollTop = at;
        }
        show(breaks);
      };
      const later = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(run, 180);
      };
      let width = 0;
      const ro =
        typeof ResizeObserver === "undefined"
          ? null
          : new ResizeObserver(() => {
              const w = (view.dom as HTMLElement).offsetWidth;
              if (w !== width) later();
              width = w;
            });
      ro?.observe(view.dom);
      const stop = editorPrefs.subscribe(later);
      later();
      return {
        update: (v, old) => v.state.doc !== old.doc && (editorPrefs.get().pages || last) && later(),
        destroy: () => {
          window.clearTimeout(timer);
          ro?.disconnect();
          stop();
        },
      };
    },
  });
