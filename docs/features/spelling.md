# Spelling without AI

Code: `src/text/spelling.ts`.

## Hunspell

The proofreader's AI is optional; spelling is not. **Spelling** (Revision › Proofs, `src/text/spelling.ts`) works for everyone, offline, with no model:
- **Hunspell**, the engine of LibreOffice and Firefox, compiled to WebAssembly (`hunspell-asm`, MIT), with LibreOffice's dictionaries: Italian (`dictionary-it`, GPL-3.0, compatible with Nonpaper's AGPL-3.0) and English (`dictionary-en`, MIT and BSD). Loaded only when first used: about 70 ms for Italian; a suggestion takes about 60 ms. (`nspell`, the pure-JavaScript port, was tried first: it took more than five minutes to load the Italian dictionary.)
- Every unknown word is a correction to accept, with the best suggestion and up to three others in the note, or a note to look at when there is none. "Let it be" adds the word to the personal dictionary, and its other marks in the scene go too.
- Left alone: the personal dictionary, the project's names (characters, places, every title in the binder), acronyms and screenplay capitals, an elision before a name or acronym («all'ANAS»). Typographic apostrophes are checked as straight ones and corrected in kind.
- It knows spelling, not grammar: «un'altro» is marked, but the suggestion is «un'altra», not «un altro». Grammar stays with the AI proofreader; LanguageTool (LGPL, local server) could do it without AI later.
- Vite uses the CommonJS build of `hunspell-asm` (alias in `vite.config.ts`): its ES build calls the Emscripten runtime as a namespace. Checked in the production build.
- Other languages need their dictionary; until then the check says so.
