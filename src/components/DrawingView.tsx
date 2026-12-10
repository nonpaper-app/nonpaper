import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Excalidraw, convertToExcalidrawElements, restoreElements } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";

// Excalidraw fonts are served locally from public/fonts (see scripts/).
(window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = import.meta.env.BASE_URL;

type Elements = readonly unknown[];

// Stable across renders: a new object here makes Excalidraw update, and that fires onChange again.
const UI_OPTIONS = { canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false } } as const;

/** Changes whenever an element is added, removed or edited (Excalidraw bumps `version` on every edit). */
const sceneVersion = (elements: Elements) =>
  (elements as readonly { id: string; version: number }[]).reduce((s, e) => s + e.version, 0) * 1e4 + elements.length;

interface Props {
  id: string;
  title: string;
  /** Already saved elements, or the drawing's initial skeleton. */
  saved: Elements | undefined;
  skeleton: unknown[] | undefined;
  onChange: (id: string, elements: Elements) => void;
}

export default function DrawingView({ id, title, saved, skeleton, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const [initial] = useState(() => ({
    elements: (saved ?? []) as never,
    appState: {
      viewBackgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--color-paper").trim() || "#fcfcfa",
      currentItemFontFamily: 1,
    },
    scrollToContent: true,
  }));

  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);

  // Excalidraw calls onChange on every pointer move, scroll and selection too: only real edits
  // reach the parent, otherwise its re-render updates Excalidraw, which calls onChange again, forever.
  // A drawing built from its skeleton differs from what was saved, so it is kept as soon as it opens.
  const lastVersion = useRef(sceneVersion(saved ?? []));
  const handleChange = useCallback(
    (elements: Elements) => {
      const v = sceneVersion(elements);
      if (v === lastVersion.current) return;
      lastVersion.current = v;
      onChange(id, elements);
    },
    [id, onChange],
  );

  useEffect(() => {
    if (!api) return;
    let alive = true;
    let tries = 0;
    // A new drawing from the skeleton must be built once the font is loaded, otherwise text
    // is measured with the fallback font and ends up clipped.
    const refresh = () => {
      if (!saved && skeleton) {
        api.updateScene({
          elements: convertToExcalidrawElements(skeleton as Parameters<typeof convertToExcalidrawElements>[0]),
        });
        api.scrollToContent(undefined, { fitToContent: true });
      } else {
        api.updateScene({
          elements: restoreElements(api.getSceneElements(), null, { refreshDimensions: true }),
        });
      }
    };
    // Excalidraw registers its FontFaces after mounting: we wait for them to appear and load.
    const waitForFont = async () => {
      while (alive && tries++ < 40) {
        const faces = [...document.fonts].filter((f) => f.family.replace(/"/g, "") === "Excalifont");
        if (faces.length) {
          await Promise.allSettled(faces.map((f) => f.load()));
          if (alive) refresh();
          return;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      // Font not found: better a drawing with imperfect text than an empty one.
      if (alive) refresh();
    };
    void waitForFont();
    return () => {
      alive = false;
    };
    // saved and skeleton are only needed the first time the drawing opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  // Each drawing has its own instance: the key in the parent recreates it on change.
  useEffect(() => {
    document.title = `${title} — Nonpaper`;
    return () => {
      document.title = "Nonpaper";
    };
  }, [title]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-baseline justify-between gap-4 px-6 pt-5 pb-3">
        <h1 className="font-display text-[24px] font-medium">{title}</h1>
        <p className="text-[12.5px] text-graphite">{t("drawing.hint")}</p>
      </div>
      <div className="mx-6 mb-6 min-h-0 flex-1 overflow-hidden rounded-[3px] shadow-[0_0_0_1px_var(--color-rule)]">
        <Excalidraw
          initialData={initial}
          excalidrawAPI={setApi}
          theme={document.documentElement.dataset.theme === "notturno" ? "dark" : "light"}
          langCode={i18n.language.startsWith("it") ? "it-IT" : "en"}
          onChange={handleChange}
          UIOptions={UI_OPTIONS}
        />
      </div>
    </div>
  );
}
