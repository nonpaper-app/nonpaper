import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./styles.css";
import App from "./App";
import { applyTheme, loadNight, loadTheme, themeNow } from "./theme";

// Before the first paint, so the wrong look doesn't flash.
applyTheme(themeNow(loadTheme(), loadNight()));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
