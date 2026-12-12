import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The same build serves the desktop app (src-tauri/) and the website's /app/: paths stay relative.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Its ES build imports the Emscripten runtime as a namespace, not as the function it is: the
      // CommonJS build works in the browser (bundled) and in tests alike.
      "hunspell-asm": "hunspell-asm/dist/cjs/index.js",
    },
  },
  clearScreen: false,
  server: { port: 5199, strictPort: true },
});
