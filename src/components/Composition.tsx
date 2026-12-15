import { useEffect, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { Minimize2 } from "lucide-react";
import { isDesktop } from "../desktop/tauriFs";

const KEY = "nonpaper-composition";
interface Prefs {
  typewriter: boolean;
  dim: boolean;
}
const load = (): Prefs => {
  try {
    return { typewriter: true, dim: true, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { typewriter: true, dim: true };
  }
};

/** The window goes full screen and comes back as it was; refusals (a browser may) leave the mode on in the window. */
async function fullscreen(on: boolean) {
  try {
    if (isDesktop()) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setFullscreen(on);
    } else if (on) await document.documentElement.requestFullscreen();
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch (e) {
    console.warn("[composition]", e);
  }
}

/** Composition mode: only the page. The line being written stays at the middle of the screen, the other paragraphs step back. */
export function Composition({ editor, pane, words, onExit }: { editor: Editor; pane: RefObject<HTMLElement | null>; words: string; onExit: () => void }) {
  const { t } = useTranslation();
  const [prefs, setPrefs] = useState(load);
  const change = (p: Partial<Prefs>) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  useEffect(() => {
    void fullscreen(true);
    let entered = false;
    // In a browser Esc leaves full screen by itself: the mode follows.
    const onFull = () => (document.fullscreenElement ? (entered = true) : entered && onExit());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open], [role=menu]")) onExit();
    };
    document.addEventListener("fullscreenchange", onFull);
    window.addEventListener("keydown", onKey, true);
    editor.commands.focus(undefined, { scrollIntoView: false });
    return () => {
      document.removeEventListener("fullscreenchange", onFull);
      window.removeEventListener("keydown", onKey, true);
      void fullscreen(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.body.toggleAttribute("data-dim", prefs.dim);
    return () => document.body.removeAttribute("data-dim");
  }, [prefs.dim]);

  useEffect(() => {
    if (!prefs.typewriter) return;
    const centre = () =>
      requestAnimationFrame(() => {
        const main = pane.current;
        if (!main || editor.isDestroyed || !editor.state.selection.empty) return;
        const line = editor.view.coordsAtPos(editor.state.selection.head);
        const box = main.getBoundingClientRect();
        main.scrollTop += (line.top + line.bottom) / 2 - (box.top + box.height * 0.45);
      });
    centre();
    editor.on("selectionUpdate", centre);
    editor.on("update", centre);
    window.addEventListener("resize", centre);
    return () => {
      editor.off("selectionUpdate", centre);
      editor.off("update", centre);
      window.removeEventListener("resize", centre);
    };
  }, [editor, pane, prefs.typewriter]);

  const chip = "rounded-md px-2 py-1 hover:bg-desk-deep aria-pressed:text-ink aria-pressed:shadow-[0_0_0_1px_var(--color-rule)]";
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center pt-10 pb-3 opacity-0 transition-opacity focus-within:opacity-100 hover:opacity-100">
      <div role="toolbar" aria-label={t("composition.label")} className="flex items-center gap-1 rounded-lg bg-paper px-2 py-1.5 text-[12.5px] text-graphite shadow-[0_0_0_1px_var(--color-rule),0_10px_30px_-14px_rgb(0_0_0/0.5)]">
        <span className="px-2 tabular-nums">{words}</span>
        <button type="button" aria-pressed={prefs.typewriter} onClick={() => change({ typewriter: !prefs.typewriter })} className={chip}>
          {t("composition.typewriter")}
        </button>
        <button type="button" aria-pressed={prefs.dim} onClick={() => change({ dim: !prefs.dim })} className={chip}>
          {t("composition.dim")}
        </button>
        <button type="button" onClick={onExit} className={`${chip} inline-flex items-center gap-1.5`}>
          <Minimize2 size={13} aria-hidden />
          {t("composition.exit")}
        </button>
      </div>
    </div>
  );
}
