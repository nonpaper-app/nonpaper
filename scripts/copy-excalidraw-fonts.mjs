// Excalidraw downloads fonts from a CDN if it can't find them locally.
// Nonpaper is local-first: we copy them into public/ on every install.
import { cpSync, existsSync } from "node:fs";

const from = "node_modules/@excalidraw/excalidraw/dist/prod/fonts";
if (existsSync(from)) cpSync(from, "public/fonts", { recursive: true });
