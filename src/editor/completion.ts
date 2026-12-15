import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { editorPrefs } from "./prefs";

/**
 * Completes names while the writer types them: the project's characters and places and the words of its
 * dictionary, in that order. The rest of the word shows in grey after the cursor; Tab takes it, Esc or
 * any other key leaves it. A plain list of the project's own words, no AI.
 */
export function complete(before: string, after: string, words: string[]): string | null {
  const typed = /[\p{L}][\p{L}\p{M}'’-]*$/u.exec(before)?.[0];
  if (!typed || typed.length < 3 || /^[\p{L}\p{N}]/u.test(after)) return null;
  // At least two letters to gain, or it is not worth a key.
  // "dell'Aud" is the article and the start of a name: the whole is tried first (O'Hara), then what follows.
  for (const t of [typed, typed.replace(/^.*['’]/u, "")]) {
    const word = t.length >= 3 && words.find((w) => w.startsWith(t) && w.length >= t.length + 2);
    if (word) return word.slice(t.length);
  }
  return null;
}

/** Single words out of titles ("Caterina Vidali") and lists, each once. */
export const wordsOf = (titles: string[]) => [...new Set(titles.flatMap((t) => t.split(/[\s,;:()"«»“”]+/)).filter((w) => w.length >= 5 && /^\p{L}/u.test(w)))];

const key = new PluginKey<string | null>("completion");

function suggest(state: EditorState, words: () => string[]) {
  const { $from, empty } = state.selection;
  if (!empty || !["paragraph", "heading"].includes($from.parent.type.name)) return null;
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, "\ufffc");
  return complete(text.slice(0, $from.parentOffset), text.slice($from.parentOffset), words());
}

export const completionPlugin = (words: () => string[]) =>
  new Plugin<string | null>({
    key,
    state: {
      init: () => null,
      apply: (tr, old, _before, state) => {
        if (tr.getMeta(key) === null) return null;
        if (!tr.docChanged) return tr.selectionSet ? null : old;
        // Only after typing: opening a document, undoing or pasting suggests nothing.
        if (!editorPrefs.get().completion || tr.getMeta("preventUpdate") || tr.getMeta("history$") || tr.getMeta("uiEvent")) return null;
        const added = state.doc.content.size - tr.before.content.size;
        return added > 0 && added <= 2 ? suggest(state, words) : null;
      },
    },
    props: {
      decorations: (state) => {
        const rest = key.getState(state);
        if (!rest) return null;
        const ghost = () => {
          const el = document.createElement("span");
          el.className = "np-ghost";
          el.setAttribute("aria-hidden", "true");
          el.textContent = rest;
          return el;
        };
        return DecorationSet.create(state.doc, [Decoration.widget(state.selection.head, ghost, { side: 1, key: rest, ignoreSelection: true })]);
      },
      handleKeyDown: (view, e) => {
        const rest = key.getState(view.state);
        if (!rest || view.composing) return false;
        if (e.key === "Tab" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          view.dispatch(view.state.tr.insertText(rest).setMeta(key, null));
          return true;
        }
        if (e.key === "Escape") {
          view.dispatch(view.state.tr.setMeta(key, null));
          return true;
        }
        return false;
      },
    },
  });
