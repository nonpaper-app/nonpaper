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

## House style (15 December 2026)

The rules of the publication a text is for, asked for by a journalist. `src/text/houseStyle.ts` (pure, tested), Settings › House style (`src/components/HouseSection.tsx`), the **House style** check in the Proofs panel (`runCheck("house")` in `App.tsx`).
- Rules: quotation marks, dash, ellipsis, Italian accents and apostrophes, euphonic d, spaces, the longest length in characters (counted in the footer, spaces included), and a list of "instead of / write" pairs; an empty replacement marks a word to avoid, with no correction to accept.
- Findings are ordinary proof marks of kind `house`: accepted one by one or with "Accept the N house style corrections", which touches only the open scene. What was left as it is is not proposed again while its surroundings stay the same.
- "Check by itself" runs the check when a text is opened in Revision. It marks; it never changes the text.
- Kept in the project (`settings.house`). "Save the house style to a file" writes a JSON to share, "Load" reads it; "Use it in new projects too" keeps a copy in `localStorage`.
- A mark never lies over another: where the spelling check or the proofreader already marked the word, theirs stays.
