# Instructions for agents (Claude Code, OpenCode, others)

- Project: **Nonpaper**, an open source writing environment for writers, inspired by Scrivener. Read `docs/VISION.md` first for the product vision and decisions.
- Language: code, code comments, documentation, commit messages, PR descriptions and issues are written in English. The project owner talks with agents in Italian: reply to them in Italian.
- Non-negotiable principle: the app's AI never writes into the author's text. It has only five roles: researcher, advisor, proofreader, sketch artist (storyboard shots and rough sketches that point at the author's own lines) and cover illustrator (a picture for the cover, never its words), with suggestions to accept or reject.
- License AGPL-3.0; commits must be signed off (`git commit -s`), per the DCO.
- AI agents are not authors: never add `Co-Authored-By` trailers for an agent. End the commit message with an `Assisted-by: <tool>` trailer instead (see CONTRIBUTING.md).
- i18n from the first commit: UI strings never go in code. They live in `src/i18n/locales/it.json` and `en.json` (Italian and English are official; other languages come from contributors).
- Never use native `<select>` elements in the UI: use custom menus (`src/components/Menu.tsx`) or segmented controls.
- Current status: web prototype (Vite + React + TypeScript). Projects are saved as `.non` folders through the File System Access API (Chrome, Edge, Arc); see `src/project/format.ts` and docs/VISION.md.
- Before committing: `pnpm typecheck` and `pnpm test`. `src/project/format.test.ts` checks that `.non` projects open as they were saved and that renaming, moving or deleting leaves no stray files: extend it when the format changes.
