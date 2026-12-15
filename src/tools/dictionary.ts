import { isDesktop } from "../desktop/tauriFs";
import { openUrl } from "../publish/handoff";

/** The Mac has a dictionary of its own, which works offline; elsewhere the word is looked up on a website. */
export const hasSystemDictionary = () => isDesktop() && /Mac/.test(navigator.userAgent);

export const dictionaryUrl = (word: string, lang: "it" | "en", system: boolean) => {
  const w = encodeURIComponent(word.trim());
  return system ? `dict://${w}` : lang === "it" ? `https://www.treccani.it/vocabolario/ricerca/${w}/` : `https://en.wiktionary.org/wiki/${w}`;
};

export const lookInDictionary = (word: string, lang: "it" | "en") => openUrl(dictionaryUrl(word, lang, hasSystemDictionary()));
