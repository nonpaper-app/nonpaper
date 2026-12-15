// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";
import it_ from "./i18n/locales/it.json";
import { RESERVED, comboOf, commands, conflicts, keyChoices, keysOf, onShortcut, setKeys, showCombo } from "./commands";
import { barGroups } from "./components/FormatBar";

const press = (key: string, o: Partial<KeyboardEvent> = {}) => ({ key, keyCode: /^[a-z0-9]$/i.test(key) ? key.toUpperCase().charCodeAt(0) : 0, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
afterEach(() => keyChoices.set({}));

describe("shortcuts", () => {
  it("reads the keys pressed, also when ⌥ makes another character", () => {
    expect(comboOf({ ...press("ƒ", { metaKey: true, altKey: true }), keyCode: 70 }, true)).toBe("Mod+Alt+F");
    expect(comboOf(press("b", { ctrlKey: true }), false)).toBe("Mod+B");
    expect(comboOf(press("b", { ctrlKey: true }), true)).toBe("Ctrl+B");
    expect(comboOf(press("b", { shiftKey: true }), true)).toBeNull();
    expect(comboOf({ ...press("à", { altKey: true }), keyCode: 222 }, true)).toBeNull();
    expect(showCombo("Mod+Alt+Enter", true)).toBe("⌥⌘↩");
    expect(showCombo("Mod+Alt+Enter", false)).toBe("Ctrl+Alt+Enter");
  });

  it("starts with no clash, nothing reserved, and a name for every command and group", () => {
    expect([...conflicts()]).toEqual([]);
    expect(commands.filter((c) => c.keys && RESERVED.has(c.keys))).toEqual([]);
    for (const c of commands) expect(it_.commands).toHaveProperty(c.id);
    for (const g of barGroups) expect(it_.editorPrefs.groups).toHaveProperty(g);
  });

  it("keeps the writer's changes, shows clashes and goes back", () => {
    setKeys("bold", "Mod+I");
    expect(conflicts().get("Mod+I")).toEqual(["bold", "italic"]);
    setKeys("bold", null);
    expect(keysOf("bold")).toBeNull();
    setKeys("bold", "Mod+B");
    expect(keyChoices.get()).toEqual({});
  });

  it("runs in the editor with the cursor, and silences a default that was moved", () => {
    const el = document.createElement("div");
    document.body.append(el);
    const editor = new Editor({ element: el, extensions: [StarterKit], content: "<p>ora</p>" });
    editor.commands.setTextSelection({ from: 1, to: 4 });
    const mac = /Mac/.test(navigator.platform);
    const hit = (key: string) => {
      const e = new KeyboardEvent("keydown", { key, keyCode: key.toUpperCase().charCodeAt(0), metaKey: mac, ctrlKey: !mac, cancelable: true, bubbles: true } as KeyboardEventInit);
      Object.defineProperty(e, "target", { value: editor.view.dom });
      if (!e.keyCode) Object.defineProperty(e, "keyCode", { value: key.toUpperCase().charCodeAt(0) });
      onShortcut(e);
      return e.defaultPrevented;
    };
    expect(hit("b")).toBe(true);
    expect(editor.getHTML()).toBe("<p><strong>ora</strong></p>");
    setKeys("bold", "Mod+K");
    expect(hit("b")).toBe(true);
    expect(editor.getHTML()).toBe("<p><strong>ora</strong></p>");
    hit("k");
    expect(editor.getHTML()).toBe("<p>ora</p>");
    editor.destroy();
  });
});
