import { useSyncExternalStore } from "react";

/** A small value kept on this computer (not in the project), shared by every part of the window that shows it. */
export function localValue<T extends object>(key: string, initial: T) {
  let value: T | undefined;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (value) return value;
    try {
      value = { ...initial, ...JSON.parse(localStorage.getItem(key) ?? "{}") } as T;
    } catch {
      value = initial;
    }
    return value;
  };
  const set = (next: T) => {
    value = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private windows may refuse: the choice lasts until the window closes.
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  return { get, set, subscribe, use: () => useSyncExternalStore(subscribe, get, get) };
}

export interface EditorPrefs {
  /** The writer's own face for the page; none: the appearance's. */
  font?: string;
  /** Points. */
  size?: number;
  leading?: number;
  /** The text shown as pages. */
  pages: boolean;
  ruler: boolean;
  /** Suggests names and the words of the dictionary while typing. */
  completion: boolean;
  /** Groups of the formatting bar the writer put away. */
  hiddenTools: string[];
}
export const editorPrefsDefault: EditorPrefs = { pages: false, ruler: false, completion: true, hiddenTools: [] };
export const editorPrefs = localValue<EditorPrefs>("nonpaper-editor", editorPrefsDefault);
export const changeEditorPrefs = (p: Partial<EditorPrefs>) => editorPrefs.set({ ...editorPrefs.get(), ...p });

/** Puts the writer's face, size and spacing over the appearance's, on every page of the window. */
export function applyEditorPrefs({ font, size, leading }: EditorPrefs) {
  const s = document.documentElement.style;
  const put = (name: string, v?: string) => (v ? s.setProperty(name, v) : s.removeProperty(name));
  put("--font-book", font && `"${font.replace(/["\;{}]/g, "")}", Georgia, serif`);
  put("--book-size", size ? `${((size * 4) / 3).toFixed(2)}px` : undefined);
  put("--book-leading", leading ? String(leading) : undefined);
}
