# Nonpaper — vision

The stable part: what Nonpaper is, the rules that do not move, and where it is going. How each feature works is in [docs/features/](README.md), one short file per area: read only the ones your task touches.

## What it is

Open source, local-first writing software inspired by Scrivener, for novelists, screenwriters, essayists and creatives in general. Made for the "old style" writer who does research: notes, photos, maps, documents and index cards next to the page, and then writes the book themselves.

Released as a desktop app (Mac, Windows, Linux, Tauri) and in the browser (Chrome, Edge, Arc). See `docs/HANDOFF.md` for the current version and the work in progress.

## The rule: the AI never writes in place of the author

The AI has five roles, and only these:

1. **Researcher**: one question to several agents (cloud with the writer's key, or local), answers side by side with their sources, saved to the binder with source, date and agent. Fact-checking of a passage.
2. **Advisor**: comments, critiques and questions in a side panel, with configurable readers (strict editor, beta reader, continuity, dialogue). It never rewrites.
3. **Proofreader**: typos, spelling, punctuation, agreement, consistency of names. Every correction is a suggestion accepted or rejected one by one; the writer's style and personal dictionary are respected.
4. **Sketch artist**: storyboard shots and rough, editable sketches that point at the author's own lines; reference pictures for mood and place.
5. **Cover illustrator**: a picture for the front cover. Title, author and back-cover text are the writer's words, set by Nonpaper in real typefaces.

**Excluded by choice, for good:** "continue writing", "generate a scene", "rewrite in the style of X", text expansion. Manifesto: *the tool does not write for you.*

Technical consequences:
- The AI never has write access to the editor: it only produces annotations and proposals.
- Every AI proposal is logged (what, which agent, accepted or not) in `ai-log.json`; the log feeds the authorship certificate, for publishers and competitions.
- BYOK: no subscription for now. Writers use their own API keys or a local model (Ollama) for free; anything must be doable locally at no cost. The manuscript is read by the local model by default; cloud agents get questions about the world, not the book. Details: [features/ai.md](features/ai.md).

## Other decisions

- **Local-first, open format.** A project is a `.non` folder of Markdown and JSON, readable without Nonpaper, versionable with git, synced by any shared folder. No account, no server holding the work. See [features/format.md](features/format.md).
- **Document types**, mixable in one project: prose (novel), screenplay (Fountain), essay (notes and bibliography). Planned: stage play, poetry (line breaks preserved exactly). The type decides editor, proofreading and export; the AI adapts to it (it does not "fix" a poem's punctuation).
- **Import loses nothing**: what cannot be converted goes to a «Da sistemare» ("To sort out") note with the original attached, and a preview comes before confirming.
- **Export follows the writer's layout exactly**: engines never stretch lines, squeeze margins or change the paper to make text fit.
- **Languages**: Italian and English are official; others come from the community (Weblate). No UI text in code. The UI language is separate from the manuscript language. Agent prompts are in English, with the instruction to answer in the user's language.
- **License**: AGPL-3.0 (a cloud service may come), DCO sign-off on every commit. Dependencies must be OSI-licensed and AGPL-compatible: tldraw and react-leaflet were rejected for their licenses.
- **No paid certificates**: Nonpaper is non-profit; builds are unsigned (ad-hoc on Mac). See [features/desktop.md](features/desktop.md).
- **No automatic upload to stores**: their terms forbid it; Nonpaper makes ready packages instead. See [features/publishing.md](features/publishing.md).

## Stack

Tauri 2 (desktop), Vite + React 19 + TypeScript, Tailwind v4, TipTap 3 (ProseMirror), i18next, Excalidraw (drawings), React Flow (concept maps), Leaflet + OpenStreetMap (maps), pdf.js (reading PDFs), pdf-lib + fontkit, docx and fflate (exports), hunspell-asm (spelling). Tests with vitest. Later: Yjs (CRDT) for live collaboration and a cloud service.

## Where it is going

- **Next:** finish the Google Drive / Docs connector (see `docs/HANDOFF.md`), then a stabilization release: import from Scrivener (what keeps writers on it), data-safety tests on sync and conflicts, a manual check on each system (Windows installer, double-click on a `.non`).
- **Later:** Microsoft (Word online / OneDrive), stage play and poetry types, footnotes at the foot of PDF pages, PDF/X interiors, bridges to editing and animation tools ([features/screenplay.md](features/screenplay.md)), live collaboration.

## Risks

- Losing a writer's text. Trust is everything: data safety comes before new features.
- Doing too much: every new external service (model names, quotas, APIs) is maintenance for a small team.
- Editor performance on long texts: one scene is loaded at a time.
- Compile and export are the boring part, but they keep users on Scrivener.

## Competitors and similar projects

- Closed: Scrivener, Storyist, Ulysses, NovelCrafter, Sudowrite. **Deckle** (one-time purchase, Mac/Windows/Linux, v1 August 2026) is the direct competitor.
- Open, without AI: Manuskript, novelWriter (GPLv3), bibisco, Skribisto. **Draftline** (MIT, local-first, continuity checking) is the closest open one.
- Same philosophy on AI: **Foolscap** (reads, does not generate); Red Stet (proofreading marks and authorship verification).

Name and brand history: [decisions/name-and-brand.md](decisions/name-and-brand.md).
