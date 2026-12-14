# Interface

Modes, appearances, the web prototype and how to start it. Code: `src/components/`, `src/App.tsx`.

## Modes and appearances
- Vite + React 19 + TypeScript + Tailwind v4 + TipTap 3 + i18next + Excalidraw. Start with `pnpm dev` at http://localhost:5199.
- Two modes: **Writing** (door closed: no AI, no red marks) and **Revision** (door open: Research, Advisor, Proofs).
- **Four appearances** to choose from ("Appearance" menu at the top, remembered between sessions): **Minimal** (default: white, iA Writer Quattro), **Editorial** (ivory and Garamond, like an Adelphi book), **Desk** (oak desktop, manila folders, typewritten sheet in Courier Prime), **Night** (dark, Literata). All colors are CSS variables: a new theme is just a block of variables.
- **Night on a timer** (on by default, 21:00 → 07:00, both editable): in the evening the app turns to Night on its own and in the morning goes back to the chosen theme, with a slow fade instead of a flash. Checked every half minute and when the window comes back, so it also follows a Mac waking from sleep.
- The sample project is in-memory; the AI roles are real (see [ai.md](ai.md)).
