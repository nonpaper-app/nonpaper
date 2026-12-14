# Instructions for agents (Claude Code, OpenCode, others)

- Project: **Nonpaper**, an open source writing environment for writers, inspired by Scrivener. Read `docs/VISION.md` (short: rules and decisions) and `docs/HANDOFF.md` (work in progress). For a feature, open only its file from the map in `docs/README.md`: do not read every doc.
- Language: code, code comments, documentation, commit messages, PR descriptions and issues are written in English. The project owner talks with agents in Italian: reply to them in Italian.
- Non-negotiable principle: the app's AI never writes into the author's text. It has only five roles: researcher, advisor, proofreader, sketch artist (storyboard shots and rough sketches that point at the author's own lines) and cover illustrator (a picture for the cover, never its words), with suggestions to accept or reject.
- License AGPL-3.0; commits must be signed off (`git commit -s`), per the DCO.
- AI agents are not authors: never add `Co-Authored-By` trailers for an agent. End the commit message with an `Assisted-by: <tool>` trailer instead (see CONTRIBUTING.md).
- i18n from the first commit: UI strings never go in code. They live in `src/i18n/locales/it.json` and `en.json` (Italian and English are official; other languages come from contributors).
- Never use native `<select>` elements in the UI: use custom menus (`src/components/Menu.tsx`) or segmented controls.
- Current status: released (see `docs/HANDOFF.md` for the version): desktop app (Tauri 2) and web app (Vite + React + TypeScript). Projects are `.non` folders: see `docs/features/format.md` and `src/project/format.ts`.
- Save tokens: search with `grep`/`rg` and read files in parts rather than whole; many source files are long.
- At the end of a session, update `docs/HANDOFF.md` and the feature file you touched.
- Before committing: `pnpm typecheck` and `pnpm test`. `src/project/format.test.ts` checks that `.non` projects open as they were saved and that renaming, moving or deleting leaves no stray files: extend it when the format changes.
