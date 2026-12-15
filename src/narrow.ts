import { useSyncExternalStore } from "react";

/**
 * Room for the columns. Below TIGHT the side panel opens over the page instead of squeezing it;
 * below NARROW (a phone, a small tablet) the binder does too, and the top bar takes two lines.
 */
export const TIGHT = 1180;
export const NARROW = 820;

const watch = (px: number) => {
  const query = `(max-width: ${px - 0.02}px)`;
  const list = () => window.matchMedia?.(query);
  return {
    now: () => list()?.matches ?? false,
    subscribe: (run: () => void) => {
      const l = list();
      l?.addEventListener("change", run);
      return () => l?.removeEventListener("change", run);
    },
  };
};
const tight = watch(TIGHT);
const narrow = watch(NARROW);
export const isTight = tight.now;
export const isNarrow = narrow.now;
export const useTight = () => useSyncExternalStore(tight.subscribe, tight.now, () => false);
export const useNarrow = () => useSyncExternalStore(narrow.subscribe, narrow.now, () => false);
