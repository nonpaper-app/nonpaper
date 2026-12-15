import { Node } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { readTabs } from "./paragraphFormat";

/** Pixels in a centimetre, on every screen (CSS). */
export const CM = 96 / 2.54;
/** Where a tab goes when the paragraph has no stop after it. */
const EVERY = 1.25;

/** The next stop after `x` (centimetres): the paragraph's own, then one every 1.25 cm. */
export function nextStop(x: number, tabs: string | null): { at: number; kind: "left" | "center" | "right" } {
  return readTabs(tabs).find((s) => s.at > x + 0.02) ?? { at: (Math.floor((x + 0.02) / EVERY) + 1) * EVERY, kind: "left" };
}

/** Gives every tab of the page the width that brings the words after it to their stop. */
export function layoutTabs(dom: HTMLElement) {
  for (const tab of dom.querySelectorAll<HTMLElement>(".np-tab")) {
    const block = tab.closest<HTMLElement>("p, h1, h2, h3, h4, h5, h6");
    if (!block) continue;
    tab.style.width = "0px";
    const origin = block.getBoundingClientRect().left - parseFloat(getComputedStyle(block).marginLeft || "0");
    const x = tab.getBoundingClientRect().left - origin;
    const stop = nextStop(x / CM, block.getAttribute("data-tabs"));
    let width = stop.at * CM - x;
    if (stop.kind !== "left") {
      // The words up to the next tab, on this line, end at the stop or sit around it.
      const range = document.createRange();
      range.setStartAfter(tab);
      const tabs = [...block.querySelectorAll(".np-tab")];
      const next = tabs[tabs.indexOf(tab) + 1];
      if (next) range.setEndBefore(next);
      else range.setEnd(block, block.childNodes.length);
      const rects = [...range.getClientRects()].filter((r) => r.width);
      const line = rects.filter((r) => Math.abs(r.top - rects[0].top) < r.height / 2);
      const after = line.length ? Math.max(...line.map((r) => r.right)) - Math.min(...line.map((r) => r.left)) : 0;
      width -= stop.kind === "right" ? after : after / 2;
    }
    tab.style.width = `${Math.max(4, width).toFixed(1)}px`;
  }
}

/** A tab typed in the text. A node of its own, so no reader of the file takes it for a space. */
export const Tab = Node.create({
  name: "tab",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,
  // After tables and lists, where Tab goes to the next cell or makes a sub-item.
  priority: 40,
  parseHTML: () => [{ tag: "span[data-tab]", priority: 100 }],
  renderHTML: () => ["span", { "data-tab": "" }, "\t"],
  renderText: () => "\t",
  addNodeView() {
    return () => {
      const dom = document.createElement("span");
      dom.className = "np-tab";
      dom.dataset.tab = "";
      dom.textContent = "\t";
      return { dom, ignoreMutation: () => true };
    };
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => {
        const { $from } = this.editor.state.selection;
        // Only in running text: Shift+Tab still leaves the page with the keyboard.
        if (!["paragraph", "heading"].includes($from.parent.type.name)) return false;
        for (let d = $from.depth - 1; d > 0; d--) if (!["blockquote"].includes($from.node(d).type.name)) return false;
        return this.editor.commands.insertContent({ type: "tab" });
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        view: (view: EditorView) => {
          let frame = 0;
          const later = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => !view.isDestroyed && layoutTabs(view.dom));
          };
          const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
          ro?.observe(view.dom);
          later();
          return {
            update: (v, old) => v.state.doc !== old.doc && later(),
            destroy: () => {
              cancelAnimationFrame(frame);
              ro?.disconnect();
            },
          };
        },
      }),
    ];
  },
});
