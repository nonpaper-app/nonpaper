import { useEffect, useRef } from "react";
import type { Editor } from "@tiptap/core";
import { changeCase, type LetterCase } from "./editor/changeCase";
import { copyFormat, pasteFormat, pastePlain } from "./editor/formatClipboard";
import { changeEditorPrefs, editorPrefs, localValue } from "./editor/prefs";
import { applyParagraphStyle } from "./editor/styles";
import { tidy } from "./editor/tidy";

/**
 * Every command that has, or can have, a keyboard shortcut. One listener reads the keys before the
 * editor does, so a shortcut the writer changed wins over the editor's own. Commands on the text run in
 * the editor that has the cursor, whichever of the open ones it is; the others are provided by the part
 * of the app that does them (`useCommands`).
 *
 * A shortcut is written "Mod+Alt+Shift+K": Mod is ⌘ on the Mac, Ctrl elsewhere.
 */
interface Command {
  id: string;
  group: "app" | "text" | "paragraph" | "tools";
  keys: string | null;
  /** Commands on the text; false when they cannot run there. "native": the key must also reach the browser. */
  run?: (editor: Editor) => unknown;
  /** Only in prose: in a script the same keys keep what they do there. */
  prose?: boolean;
}

const ch = (e: Editor) => e.chain().focus();
const cases = (how: LetterCase) => (e: Editor) => changeCase(e, how, document.documentElement.lang || "it");

export const commands: Command[] = [
  { id: "settings", group: "app", keys: "Mod+," },
  { id: "search", group: "app", keys: "Mod+Shift+F" },
  { id: "export", group: "app", keys: "Mod+E" },
  { id: "compose", group: "app", keys: "Mod+Alt+Enter" },
  { id: "previous", group: "app", keys: "Mod+Alt+ArrowUp" },
  { id: "next", group: "app", keys: "Mod+Alt+ArrowDown" },
  { id: "back", group: "app", keys: null },
  { id: "forward", group: "app", keys: null },
  { id: "dictation", group: "app", keys: "Mod+Shift+D" },
  { id: "pages", group: "app", keys: null, run: () => changeEditorPrefs({ pages: !editorPrefs.get().pages }) },
  { id: "ruler", group: "app", keys: null, run: () => changeEditorPrefs({ ruler: !editorPrefs.get().ruler }) },

  { id: "bold", group: "text", keys: "Mod+B", run: (e) => ch(e).toggleBold().run() },
  { id: "italic", group: "text", keys: "Mod+I", run: (e) => ch(e).toggleItalic().run() },
  { id: "underline", group: "text", keys: "Mod+U", run: (e) => ch(e).toggleUnderline().run() },
  { id: "strike", group: "text", keys: "Mod+Shift+S", run: (e) => ch(e).toggleStrike().run() },
  { id: "highlight", group: "text", keys: "Mod+Shift+H", run: (e) => ch(e).toggleHighlight().run() },
  { id: "superscript", group: "text", keys: "Mod+.", run: (e) => ch(e).toggleSuperscript().run() },
  { id: "subscript", group: "text", keys: null, run: (e) => ch(e).toggleSubscript().run() },
  { id: "upper", group: "text", keys: null, run: cases("upper") },
  { id: "lower", group: "text", keys: null, run: cases("lower") },
  { id: "title", group: "text", keys: null, run: cases("title") },

  { id: "body", group: "paragraph", keys: "Mod+Alt+0", prose: true, run: (e) => applyParagraphStyle(e, "body") },
  { id: "h1", group: "paragraph", keys: "Mod+Alt+2", prose: true, run: (e) => applyParagraphStyle(e, "h1") },
  { id: "h2", group: "paragraph", keys: "Mod+Alt+3", prose: true, run: (e) => applyParagraphStyle(e, "h2") },
  { id: "h3", group: "paragraph", keys: "Mod+Alt+4", prose: true, run: (e) => applyParagraphStyle(e, "h3") },
  { id: "quote", group: "paragraph", keys: "Mod+Shift+B", prose: true, run: (e) => ch(e).toggleBlockquote().run() },
  { id: "bullets", group: "paragraph", keys: "Mod+Shift+8", prose: true, run: (e) => ch(e).toggleBulletList().run() },
  { id: "numbers", group: "paragraph", keys: "Mod+Shift+7", prose: true, run: (e) => ch(e).toggleOrderedList().run() },
  { id: "left", group: "paragraph", keys: "Mod+Shift+L", prose: true, run: (e) => ch(e).setTextAlign("left").run() },
  { id: "center", group: "paragraph", keys: "Mod+Shift+E", prose: true, run: (e) => ch(e).setTextAlign("center").run() },
  { id: "right", group: "paragraph", keys: "Mod+Shift+R", prose: true, run: (e) => ch(e).setTextAlign("right").run() },
  { id: "justify", group: "paragraph", keys: "Mod+Shift+J", prose: true, run: (e) => ch(e).setTextAlign("justify").run() },
  { id: "pageBreak", group: "paragraph", keys: "Mod+Shift+Enter", prose: true, run: (e) => ch(e).insertPageBreak().run() },

  { id: "comment", group: "tools", keys: "Mod+Shift+M" },
  { id: "annotation", group: "tools", keys: "Mod+Shift+A", run: (e) => ch(e).toggleAnnotation().run() },
  { id: "footnote", group: "tools", keys: "Mod+Alt+F", run: (e) => e.commands.insertContent({ type: "footnote", attrs: { note: "" } }) },
  { id: "copyFormat", group: "tools", keys: "Mod+Alt+C", run: copyFormat },
  { id: "pasteFormat", group: "tools", keys: "Mod+Alt+V", run: pasteFormat },
  { id: "pastePlain", group: "tools", keys: "Mod+Shift+V", run: (e) => pastePlain(e, true) },
  { id: "tidySpaces", group: "tools", keys: null, run: (e) => tidy(e, "spaces") },
  { id: "tidyQuotes", group: "tools", keys: null, run: (e) => tidy(e, "curly") },
];
const byId = new Map(commands.map((c) => [c.id, c]));

const isMac = () => typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform);

/* ---------- Writing a shortcut ---------- */

const NAMED = new Set(["Enter", "Tab", "Space", "Backspace", "Delete", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

/** The shortcut a key press makes, or null when it is only typing. */
export function comboOf(e: Pick<KeyboardEvent, "key" | "keyCode" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">, mac = isMac()): string | null {
  // keyCode follows the writer's keyboard layout, also where ⌥ or ⇧ turn the letter into another character.
  const k =
    e.keyCode >= 65 && e.keyCode <= 90
      ? String.fromCharCode(e.keyCode)
      : e.keyCode >= 48 && e.keyCode <= 57
        ? String.fromCharCode(e.keyCode)
        : e.key === " "
          ? "Space"
          : NAMED.has(e.key) || /^F\d{1,2}$/.test(e.key) || (e.key.length === 1 && e.key !== "+")
            ? e.key.length === 1
              ? e.key.toUpperCase()
              : e.key
            : null;
  if (!k) return null;
  const mod = mac ? e.metaKey : e.ctrlKey;
  const ctrl = mac && e.ctrlKey;
  if (!mod && !ctrl && !/^F\d/.test(k) && !(e.altKey && k.length > 1)) return null;
  return [mod && "Mod", ctrl && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", k].filter(Boolean).join("+");
}

const GLYPH: Record<string, string> = { Enter: "↩", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Backspace: "⌫", Delete: "⌦", Tab: "⇥", Space: "␣" };
/** A shortcut as the writer's keyboard names it: ⌥⌘F, or Ctrl+Alt+F. */
export function showCombo(combo: string | null, mac = isMac()): string {
  if (!combo) return "";
  const parts = combo.split("+");
  const k = parts.pop()!;
  if (!mac) return [...parts.map((p) => (p === "Mod" ? "Ctrl" : p)), k].join("+");
  const has = (m: string) => parts.includes(m);
  return `${has("Ctrl") ? "⌃" : ""}${has("Alt") ? "⌥" : ""}${has("Shift") ? "⇧" : ""}${has("Mod") ? "⌘" : ""}${GLYPH[k] ?? k}`;
}

/** Keys that belong to the system or to every text field. */
export const RESERVED = new Set(["Mod+C", "Mod+X", "Mod+V", "Mod+A", "Mod+Z", "Mod+Shift+Z", "Mod+Y", "Mod+Q", "Mod+W", "Mod+H", "Mod+M", "Mod+Tab", "Mod+N", "Mod+T"]);

/* ---------- The writer's choices ---------- */

/** Only what differs from the defaults: an id and its keys ("" for none). */
export const keyChoices = localValue<Record<string, string>>("nonpaper-shortcuts", {});
export const keysOf = (id: string, choices = keyChoices.get()): string | null => (id in choices ? choices[id] || null : (byId.get(id)?.keys ?? null));
export function setKeys(id: string, combo: string | null) {
  const { [id]: _old, ...rest } = keyChoices.get();
  keyChoices.set((byId.get(id)?.keys ?? null) === combo ? rest : { ...rest, [id]: combo ?? "" });
}
/** Shortcuts given to more than one command. */
export function conflicts(choices = keyChoices.get()): Map<string, string[]> {
  const used = new Map<string, string[]>();
  for (const c of commands) {
    const k = keysOf(c.id, choices);
    if (k) used.set(k, [...(used.get(k) ?? []), c.id]);
  }
  return new Map([...used].filter(([, ids]) => ids.length > 1));
}
/** What to show beside a command: " (⌘B)", or nothing. */
export function useKeyHint() {
  const choices = keyChoices.use();
  return (id: string) => {
    const k = showCombo(keysOf(id, choices));
    return k ? ` (${k})` : "";
  };
}

/* ---------- Running ---------- */

type Handler = (editor: Editor | null) => unknown;
const handlers = new Map<string, Handler[]>();

/** Provides commands for as long as the component is there. A handler returns false to let another one try. */
export function useCommands(provided: Record<string, Handler>) {
  const latest = useRef(provided);
  latest.current = provided;
  const ids = Object.keys(provided).join();
  useEffect(() => {
    const mine = ids.split(",").map((id) => [id, (e: Editor | null) => latest.current[id](e)] as const);
    for (const [id, h] of mine) handlers.set(id, [...(handlers.get(id) ?? []), h]);
    return () => {
      for (const [id, h] of mine) handlers.set(id, (handlers.get(id) ?? []).filter((x) => x !== h));
    };
  }, [ids]);
}

/** True when the command ran; "native" when the browser must see the key too. */
export function runCommand(id: string, editor: Editor | null): boolean | "native" {
  const c = byId.get(id);
  if (!c) return false;
  if (c.run) {
    if (!editor && c.group !== "app") return false;
    if (c.prose && !["paragraph", "heading"].includes(editor!.state.selection.$from.parent.type.name)) return false;
    const r = c.run(editor!);
    return r === "native" ? r : true;
  }
  return [...(handlers.get(id) ?? [])].reverse().some((h) => h(editor) !== false);
}

/** The editor the event happened in (Tiptap leaves itself on its element). */
export const editorAt = (target: EventTarget | null): Editor | null =>
  ((target instanceof Element ? target.closest(".ProseMirror") : null) as { editor?: Editor } | null)?.editor ?? null;

/** Set while the settings page listens for a new shortcut. */
export const listening = { now: false };

export function onShortcut(e: KeyboardEvent) {
  if (listening.now || e.isComposing) return;
  const combo = comboOf(e);
  if (!combo) return;
  const stop = () => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const editor = editorAt(e.target);
  const mine = commands.filter((c) => keysOf(c.id) === combo);
  for (const c of mine) {
    const done = runCommand(c.id, editor);
    if (done === "native") return;
    if (done) return stop();
  }
  // A default the writer moved elsewhere must not go on working through the editor's own keys.
  if (!mine.length && editor && commands.some((c) => c.keys === combo && keysOf(c.id) !== combo)) stop();
}
export function useShortcutKeys() {
  useEffect(() => {
    window.addEventListener("keydown", onShortcut, true);
    return () => window.removeEventListener("keydown", onShortcut, true);
  }, []);
}
