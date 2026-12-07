import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import it from "./locales/it.json";
import en from "./locales/en.json";

// Italian and English are official; other languages will come from Weblate.
export const uiLanguages = [
  { code: "it", label: "Italiano" },
  { code: "en", label: "English" },
] as const;

const KEY = "nonpaper.lang";
const known = (l: string | null | undefined) => uiLanguages.find((u) => l?.toLowerCase().startsWith(u.code))?.code;

/** `?lang=en` in the address (links from the website), then the saved choice, then the browser's language. */
function startLanguage() {
  const fromUrl = known(new URLSearchParams(location.search).get("lang"));
  if (fromUrl) localStorage.setItem(KEY, fromUrl);
  return fromUrl ?? known(localStorage.getItem(KEY)) ?? known(navigator.language) ?? "en";
}

void i18n.use(initReactI18next).init({
  resources: { it: { translation: it }, en: { translation: en } },
  lng: startLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
  localStorage.setItem(KEY, lng);
});
document.documentElement.lang = i18n.language;

export default i18n;
