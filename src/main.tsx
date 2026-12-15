import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./styles.css";
import App from "./App";
import { GoogleBridge } from "./components/GoogleBridge";
import { applyTheme, loadNight, loadTheme, themeNow } from "./theme";

// Before the first paint, so the wrong look doesn't flash.
applyTheme(themeNow(loadTheme(), loadNight()));

// The desktop app sends the writer here, in the browser, to reach Google Drive (see connectors/google.ts).
const params = new URLSearchParams(location.search);

createRoot(document.getElementById("root")!).render(
  <StrictMode>{params.get("connect") === "google" ? <GoogleBridge params={params} /> : <App />}</StrictMode>,
);
