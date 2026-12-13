# Nonpaper — vision document (draft)

> Chosen name: **Nonpaper** (2026-12-03). The folder is still called `writener`.
> Decisions made on 2026-12-03 in a brainstorming session.

## What it is
Open source, local-first writing software inspired by Scrivener, for novelists, screenwriters and creatives in general.
Designed for the "old style" writer who needs to do research. In the future it will also be usable via the web and the cloud.

## Guiding principle: the AI never writes in place of the author
The AI has only five roles:

1. **Researcher**
   - One question sent to several selectable agents (Perplexity, Claude, GPT, Gemini, DeepSeek, Qwen, Kimi, local Ollama), with the answers side by side and their sources.
   - Shown as a notebook: questions and answers stay in order, earlier questions fold to one line, you write at the bottom and pick the agents from a menu in the field. Ink on paper, no accent colour: the answers read like notes, not like a chat app.
   - One-click saving to the binder's "Research" folder, with source, date and the agent used.
   - Fact-checking of a selected passage.
2. **Advisor**
   - Comments, critiques and asks questions in a side panel. It never rewrites.
   - Configurable personas: strict editor, beta reader, dialogue expert, continuity checker, genre expert.
   - Reads the project context (characters, places, timeline) only with the author's permission.
3. **Proofreader**
   - Typos, spelling, punctuation, agreement, consistency of names and spellings.
   - Every correction is a **suggestion to accept or reject one by one** (like Word's tracked changes).
   - Respects the author's style: personal dictionary and a list of deliberate choices (dialect, archaisms, unusual punctuation).

4. **Sketch artist** (planned, see "AI help with storyboards and drawings")
   - Not everyone can draw: from a scene it proposes shots and rough, editable sketches; from a description, a plan or a map.
   - Like the proofreader, everything it makes is a proposal to keep or discard, and it never touches the text.

5. **Cover illustrator** (12 December 2026, see "Covers")
   - From the writer's description, a picture for the front cover, with the model the writer chooses (or none: their own picture, or type only).
   - It only ever makes the picture: title, author and back-cover text are the writer's words, set by Nonpaper in real typefaces. Each picture is a proposal to keep or discard, logged, and named as AI-generated in the authorship certificate.

**Excluded by choice:** "continue writing", "generate a scene", "rewrite in the style of X", text expansion.
Manifesto: *the tool does not write for you.*

**Resulting technical constraints:**
- The AI never has direct write access to the editor: it only produces annotations and suggestions.
- Every AI intervention is logged (what was suggested, by which agent, whether it was accepted), also for transparency towards publishers and competitions.
- BYOK: users use their own API keys, stored in the system keychain.

## Users and document types
For everyone. The core is shared (binder, research, AI, snapshots, targets, export); every document has a **type** that determines the editor, proofreading and export. Different types can be mixed in one project.

| Type | Editor | Export | Release |
|---|---|---|---|
| Prose | free text, scenes | DOCX, EPUB, manuscript PDF | v1 |
| Screenplay | Fountain (scene, action, character, dialogue) | standard-format PDF, FDX | v1 |
| Stage play | character, line, stage direction | script PDF | v1.x |
| Essay | notes and bibliography | DOCX, PDF with citations | done 12 December 2026 (see "Essays: notes and citations") |
| Poetry | line breaks and spacing preserved exactly | PDF | v2 |

The AI adapts to the type too (e.g. the proofreader does not "fix" the punctuation of a poem).

## Languages
- Italian and English are official; other languages come from the community via **Weblate**.
- i18n set up from the first commit: no text written in code, catalogs managed with i18next or Lingui in ICU format.
- The UI language is separate from the manuscript language (per project or per scene).
- Agent prompts are written in English, with the instruction to answer in the user's language.

## License
- **AGPL-3.0**, suitable since a cloud service is planned.
- **DCO** (sign-off) on contributors' commits.

## Proposed stack (to be confirmed)
- Desktop shell: **Tauri** (alternative: Electron)
- UI: React + TypeScript
- Editor: TipTap / ProseMirror
- Project format: a folder with Markdown + JSON/SQLite for metadata (readable, versionable with git)
- Screenplay: Fountain
- Export: Pandoc
- AI: a single interface to the providers (Vercel AI SDK, OpenAI-compatible endpoints, OpenRouter, Ollama)
- Sync between devices: a shared folder (done 12 December 2026, see "Sync between devices"). Live collaboration and a cloud service: Yjs (CRDT), later

## MVP (draft, to be defined)
1. Tree binder (folders, scenes, research, characters) with one editor per scene
2. Corkboard and outline with each scene's synopsis and status
3. AI Research panel with 2–3 providers + Ollama, and saving of results to the binder
4. Proofreader with suggestions to accept or reject
5. Word targets, snapshots, export with Pandoc
6. Prose and screenplay

## The world of the story (beyond the text)
Decided on 2026-12-04:
- **Board**: opening a folder shows its items as index cards (red line, blue lines) that can be reordered by dragging, plus free-floating colored sticky notes.
- **Drawings** (Italian: *Tavole*): drawings, house floor plans, maps and diagrams with **Excalidraw** (MIT, compatible with the AGPL, hand-sketched look). No real CAD: that is a different category of software. Excalidraw's fonts are served locally, not from a CDN.
- **Photos and PDFs**: dragged in or added to Research, viewable next to the text.
- **Notebook**: notes for every binder item, also available in Writing mode (door closed). The AI advisor reads it only with the author's permission.
- tldraw rejected: its license is not purely open source.
- **Concept maps** (React Flow, MIT): free ideas (yellow sticky notes) and binder items (characters, places, scenes) connected by threads with a label ("calls her Katerina", "suspicion"). Double-clicking a binder item opens it.
- **View switcher** at the top: Page / Board / Timeline / Maps / Places, as in Scrivener. Board opens the folder of the current scene.
- **Timeline:** read top to bottom, one line for the story with a dot per scene and its date in the story (`when` on the scene). Plotlines are the colours of the cards; clicking one in the bar picks out its scenes. **Story / Chronology** switches between reading order and the order things happen, and the cards slide between the two. **"What if…?"** branches leave a scene on a curve and run alongside the story with hypothetical scenes (title and synopsis, written by the author); a branch can be archived, or adopted, which adds its scenes, empty, to the manuscript. Saved in `timeline.json`.
- **Notebook** pages also exist for Places and Timeline, which have no binder item of their own.
- **Places on the map** (OpenStreetMap with Leaflet, BSD-2): every place has a pin that can be moved with a click, and there is a map of all the project's places. No react-leaflet (Hippocratic license, not OSI).
- **Traveling to places**: links without API keys to Panoramax (street-level photos, open), Mapillary and Google Street View; a **Today / In <year of the story>** comparison with integrated OpenHistoricalMap.
- **Offline map of the places** (December 2026, `src/maps/area.ts`). tile.openstreetmap.org forbids offline use and "save this area" features, so the saved area does not come from there. In the desktop app, the Atlas offers to save the area of the places in the project:
  - a box around the placed places, with a 2 km margin, at most 30 km a side;
  - taken from the Protomaps daily planet build (one PMTiles file, data © OpenStreetMap contributors, ODbL) with range requests, the way `pmtiles extract` does it, zoom 0–15;
  - written as a PMTiles v3 archive in `atlas/places.pmtiles` (Trieste in the sample: 98 tiles, 4.3 MB, about 25 s);
  - drawn on this computer by protomaps-leaflet (BSD-3), with the same print-like filter as the online map.
  Inside the area the map works without a connection and travels with the project. Outside it, the online OpenStreetMap tiles are only browsed interactively, which their policy allows. The download is desktop-only because the build sends no CORS headers. `format.test` covers the round trip.
- **Search on the map** (December 2026, `src/maps/geocode.ts`, `MapSearch`). The box over every map takes an address or a place name, searched with Nominatim on Enter only: at most one request a second, and the desktop app sends an identifying User-Agent. It also takes coordinates or a Google Maps or OpenStreetMap link. On a place's card the pin moves there. In the atlas the map goes there, with "New place here". The card shows the coordinates, with a copy button.
- Later: the integrated Panoramax viewer (@panoramax/web-viewer, MIT).

## UI prototype (2026-12-04)
- Vite + React 19 + TypeScript + Tailwind v4 + TipTap 3 + i18next + Excalidraw. Start with `pnpm dev` at http://localhost:5199.
- Two modes: **Writing** (door closed: no AI, no red marks) and **Revision** (door open: Research, Advisor, Proofs).
- **Four appearances** to choose from ("Appearance" menu at the top, remembered between sessions): **Minimal** (default: white, iA Writer Quattro), **Editorial** (ivory and Garamond, like an Adelphi book), **Desk** (oak desktop, manila folders, typewritten sheet in Courier Prime), **Night** (dark, Literata). All colors are CSS variables: a new theme is just a block of variables.
- **Night on a timer** (on by default, 21:00 → 07:00, both editable): in the evening the app turns to Night on its own and in the morning goes back to the chosen theme, with a slow fade instead of a flash. Checked every half minute and when the window comes back, so it also follows a Mac waking from sleep.
- First palette (superseded): grey-green desk, white page; blue pencil for the AI, red pencil only for corrections. Fonts: Literata for the text, Instrument Sans for the interface.
- The sample project is in-memory; the AI roles are real (see "The AI at work" below).
- **Desktop app (Tauri 2)** in `src-tauri/`: `pnpm desktop` runs it, `pnpm tauri build` makes `Nonpaper.app` (30 MB installed, 22 MB zipped). WebKit has no File System Access API, so `src/desktop/tauriFs.ts` gives `format.ts` the same handles backed by real paths (plugin-fs, scope limited to the home folder and external drives); folders are chosen with the system dialog, the last project is remembered by path, exports open a Save dialog.
- **Dictation is on demand**: the system's dictation by default; Qwen3-ASR is never bundled and is downloaded only if the writer picks it in Settings → Dictation (0.6B ≈ 1.9 GB or 1.7B ≈ 4.7 GB, into the app's data folder, removable). It runs inside the app: antirez/qwen-asr (C, MIT) is vendored in `src-tauri/vendor/qwen-asr` and compiled by `build.rs`; audio goes to Rust as raw 16 kHz float32 (`src-tauri/src/dictation.rs`).
  - macOS: Apple Accelerate. Linux: OpenBLAS if present at build time, otherwise the engine's own NEON/AVX kernels.
  - Windows: the engine uses mmap, pthreads and sys/time, so it is not built there yet; Settings say so and offer Win+H. Porting needs a small POSIX shim (MapViewOfFile, winpthreads) or an upstream patch.
  - ChromeOS: the web version works fully in Chrome (File System Access API) with the system's dictation (Search+D); the Linux .deb also runs in the Linux environment, CPU only.

## Risks
- Editor performance on long texts: load one scene at a time.
- Compile and export: it is the boring part, but it is what keeps users on Scrivener.
- Wanting too many features: the MVP must stay small.

## Competitors and similar projects to study
- Scrivener, Storyist, Ulysses, NovelCrafter, Sudowrite (closed source)
- Manuskript, novelWriter (GPLv3), bibisco, Skribisto (open source, no AI)
- **Draftline**: open source (MIT), local-first, with continuity checking. It is the closest competitor, to be analyzed.
- Red Stet: a tool with proofreading marks and authorship verification.
- **Deckle**: commercial (one-time purchase), a Scrivener alternative for Mac, Windows and Linux, v1 released in August 2026. It is the direct competitor.
- **Foolscap**: reads the manuscript without generating text. Same philosophy on AI, to be studied.

## Name: Nonpaper (decided)
Rejected by the owner (did not like them):
- Monomyth, Threshold, Mentor, Itaca, Herald, Nostos, Cerca, Varco, Katabasis, Filo, Talisman
- Scrivano, Prefer Not, Deleatur, Raimundo
- Ideal Reader, Closed Door, Esattezza, Molteplicità
- Galeotto/Galeottus, Selva, Duca

Already used by others (to avoid): Bartleby (book layout app + the bartleby.com trademark), Stet (Red Stet), Fossil (Fossil SCM), Virgilio (Virgilio.it), Canto (digital asset management software), Elixir (programming language), Paperback (open source iOS manga reader), Deckle, Foolscap, Flyleaf, Quire (project management).

**Chosen: Nonpaper** (2026-12-03)
- Meaning according to the author: *"I write on paper but I don't write on paper, and the 'non' recalls Saramago"*.
- "paper" + "non": the feel of paper without the paper. It sounds like a negation, consistent with "the AI does not write for you".
- The "non" recalls Saramago's *The History of the Siege of Lisbon* (Italian: *Storia dell'assedio di Lisbona*), where the proofreader adds a "not" and changes History. Here the AI proofreads but does not rewrite.
- Possible taglines: "Scrivi su carta. Senza carta." (Write on paper. Without paper.) / "La carta che non c'è." (The paper that isn't there.) / "Paper, without the paper."
- In diplomacy a *non-paper* is an informal, unofficial and unsigned document: in other words, a draft.
- Domains: nonpaper.io and nonpaper.org available; nonpaper.com registered; .app/.dev to be checked.
- GitHub: the "nonpaper" account already exists; an alternative organization is needed (e.g. nonpaper-app).
- Conflicts: "No Paper App" (iOS client for Paperless), a minor conflict. Trademarks on EUIPO/TMview/USPTO to be checked.

Alternative: **Abulafia** (Belbo's computer in Eco's *Foucault's Pendulum*). Against: there is an old Mac app "Abulafia" for creating ebooks, abulafia.io/.org are registered, the GitHub account is taken, and the association with the kabbalist.

Direction the owner likes: names like "Paperback", inspired by the Beatles' *Paperback Writer* (a concrete object from publishing, short, in English).
- Under evaluation: **Paperwriter** (to be checked).
- "Paperback Writer" is not recommended: legal risk with Apple Corps, and it is long.
- Ideas to keep: "Dear Sir or Madam" as a tagline or welcome message; "Let it be" (= stet) as the label of the button that rejects an AI suggestion.

To do: register nonpaper.io/.org, check trademarks (TMview, USPTO, classes 9 and 42), create the GitHub organization (e.g. nonpaper-app).

## Next steps
1. Define the MVP in detail
2. Confirm the stack
3. Write the implementation plan
4. Scaffold the repo (AGPL, DCO, i18n, project structure)

## Import

Principle: import loses nothing. Whatever we cannot convert ends up in a «Da sistemare» ("To sort out") note with the original attached, and the binder preview is always shown before confirming.

- **v1:** Scrivener (`.scriv`), Word/Google Docs (`.docx`, with mammoth.js), Markdown and plain text (folders too: Obsidian, Ulysses, iA Writer), Fountain, Final Draft (`.fdx`), **PDF** (done in the prototype, see below).
- **v1.x:** ODT, RTF, EPUB, Plottr / Aeon Timeline / Campfire (characters and places), saved web pages with their source.

## PDF

Everything runs locally with pdf.js (Apache-2.0); no file leaves the computer.

- **PDF as research** (done): reading with selectable text, zoom, text search (ignores case and accents), **yellow highlighter** — every highlight becomes a Research note with the quotation and page, placed right below the PDF.
- **PDF as manuscript** (done, button next to «Manoscritto» / "Manuscript"): rebuilds lines and paragraphs, removes repeated running heads and page numbers, rejoins hyphenated words, recognizes chapters (keywords, Roman numerals, font size) and scene breaks (`* * *`, `⁂`). Headings recognized only by font size are flagged for checking. Imported words do not count toward the daily target.

## AI: personal keys

Decision (December 2026): **no subscription for now**. AI features use the API keys of the person using Nonpaper (Settings › AI agents) or Ollama locally, for free. A possible subscription will be evaluated later, without removing the option to use one's own keys or Ollama.

Features that require an agent (blue «Con AI» / "With AI" label in the interface):
- **Ask the PDF**: an agent reads the whole document and answers citing the pages (in the prototype: simulated local search);
- **OCR of scans** (PDFs without text);
- **AI reconstruction** of difficult manuscripts (complex layouts, dialogue, notes).

The rules still apply: the AI never writes into the text, and anyone using Ollama locally must be able to do everything for free.

### Which AI for which job, and why (12 December 2026)

| Job | Default | Why |
|---|---|---|
| Proofreader, advisor, continuity, characters, "Your manuscript" | **Local model with Ollama** (Gemma 4 12B) | They read the manuscript. Locally it never leaves the computer, it costs nothing and has no daily limit. |
| Research | **Cloud agents** with the writer's key | Questions about the world ("the port of Trieste in 1923"), not the book. These need web search, which the local model cannot do. |

**Local model.** Gemma 4 12B (Google, **Apache 2.0** since Gemma 4: free and open, commercial use allowed) is about 7.7 GB and runs well on a Mac with 16–18 GB.
- In our tests it found real typos, wrote a sensible critique in good Italian and answered questions about the manuscript correctly.
- It is not a full proofreader: on its first pass it missed «perchè», and it sometimes explains a right correction with the wrong reason.
- Left free on subtle judgements it made false alarms. That is why continuity compares only clear-cut facts with an explicit yes/no verdict, ages are computed in code, and character proposals must be proper names.
- Before sending a book out, a human reread or a large model is still worth it. Every finding is a proposal, so a wrong one costs one click.

**Bigger free models.** antirez's DwarfStar (ds4) runs DeepSeek, GLM and Qwen open-weight models locally, but needs 64–96 GB or more. For writers with that hardware, Research has an **"OpenAI-compatible server"** agent (done 12 December 2026): address, optional key and model, for LM Studio (`http://localhost:1234/v1`), llama.cpp's `llama-server` (port 9931 by default now), vLLM, ds4 or a provider not listed. It has no web search, so its answers are marked as unverified. Ollama works through it too, but its own agent is better: through the OpenAI API Ollama lets Gemma 4 reason at length (four minutes for one question in our test).

**Gemini's free tier.** Google no longer publishes fixed figures; AI Studio shows them per project. Recent unofficial readings give Flash about 5 requests a minute and **20 a day**, and Flash-Lite about 500 a day. Counters reset at midnight Pacific time and apply per project, not per key.
- **Privacy is the real limit.** On the free tier Google may use what is sent to improve its products, and human reviewers may read it. So Gemini free is fine for research and **not for the manuscript**: we never send the manuscript there by default, and Settings › AI agents says so next to Gemini.
- 20 a day is too few for proofreading anyway, because each scene is split into chunks of about 3,500 characters and each chunk is one request.
- **Search grounding is not free.** Tested with a real free-tier key on 12 December 2026: every request with the `google_search` tool got 429 at once, on Flash and on Flash-Lite. The same question without the tool got 200 from Flash. So on the free tier Gemini answers from what it knows, with no sources.
- **The chain** (`askGeminiChain` in `src/ai/research.ts`):
  1. the chosen model with Google Search, which gives sources;
  2. on 429, the same model without search. The answer is marked "no web search: no sources, to be checked", and the prompt asks it to say what needs checking;
  3. on another 429, and only if the **optional fallback** is on (off by default; Settings › AI agents), `gemini-flash-lite-latest` without search, which has a larger daily quota.
- Other errors are never hidden behind the chain. Every error reaches the writer as a plain sentence (quota, key, model, network, server), never as raw JSON; the details go to the console.
- What the test showed: Flash without search answered well (the 1923 tram on the Rive) and, as asked, pointed to what to check in the archives. It still named a source that we could not confirm, which is exactly why these answers are marked as unverified.

## Brand

Decided on 4 December 2026: a **folded N** symbol (a strip of paper folded twice; the diagonal, the back of the sheet, is at 45% transparency) and the name **"nonpaper"** in lowercase in **Fraunces** (weight 600, opsz 72, SOFT 100). The symbol alone serves as the favicon and app icon. Components: `src/components/Logo.tsx`, `public/favicon.svg`.

## Project file format: `.non`

Decided on 4 December 2026. A project is a **folder ending in `.non`** (e.g. `Il guardiano del faro.non/`), like Scrivener's `.scriv` but readable without Nonpaper:

```
Il guardiano del faro.non/
  project.json                     binder structure, statuses, project settings
  manuscript/01-part-one/01-chapter-1/01-the-pier.md
  research/  characters/  places/  notes and cards in Markdown
  boards/  maps/  drawings/        sticky notes, concept maps, drawings (JSON / .excalidraw)
  media/                           photos and PDFs, with their highlights next to them
```

- On macOS it is registered as a document package: it shows as a single file with the N icon and opens on double-click (Show Package Contents reveals the folder).
- On Windows and Linux it is a normal folder whose name ends in `.non`.
- Text is plain Markdown, so the novel stays readable with any editor and works with Git, Dropbox, iCloud and future sync. Nobody is locked in.
- Storyboard photos are image files in `media/storyboard/<shot>.<ext>`; the `.storyboard.json` keeps only their path.
- Implemented in the web prototype (`src/project/format.ts`): autosave about a second after each change, reopening of the last project on start, “Save this project…” for the sample. Text is converted HTML ⇄ Markdown with turndown and marked (both MIT). Photos and PDFs are written once; files of renamed or deleted items are removed. Safari and Firefox lack the File System Access API: they get saving with the desktop app (Tauri).
- **Screenplays** (`"kind": "screenplay"` in `project.json`): each scene is a `.fountain` file instead of `.md`, the shots of a scene sit next to it as `<scene>.storyboard.json` (sketches stored as vector strokes in a 160×90 frame, photos inline), and `script.fountain` holds the whole script with a title page, rebuilt on every save, so it opens directly in Highland, Fade In, Slugline or Final Draft.
- `.non` is also used by two niche formats (nonogram puzzles, a 1994 *TIE Fighter* mouse settings file); neither is a practical conflict. `.nonpaper` was the unambiguous but longer alternative.

## Screenplay and storyboard (prototype, 4 December 2026)

- A project is a **Novel** or a **Screenplay**, chosen in New project; both samples can be opened from the project menu to see the difference.
- Screenplay editor: Courier Prime, industry layout; elements Scene heading, Action, Character, Parenthetical, Dialogue, Transition. Enter moves to the element that usually follows, Tab / Shift-Tab cycle the element, typing `INT. ` / `EXT. ` / `EST. ` makes a scene heading and an all-caps line ending in `:` a transition. Character cues complete from the Characters section (`bru` + Enter → `BRUNO`). A new scene heading inside a scene splits it: a new scene appears in the binder, named after its heading. The status bar estimates pages and minutes (≈ 55 lines a page, a page a minute).
- Storyboard: a view next to Page, per scene. Each shot has a 16:9 frame to sketch in freehand (mouse, pen or finger) or a photo, framing (extreme long … POV), camera move, duration in seconds and a description, which can be taken from a line of the script. Shots can be reordered. The Animatic plays the shots for their duration with a proportional timeline.
- **Production drafts** (done 12 December 2026, `src/screenplay/production.ts`):
  - **Dual dialogue**: a cue marked "Dual" speaks with the one before; Fountain `^`, Final Draft `<DualDialogue>`, two columns in the PDF and a borderless table in the DOCX.
  - **Revisions in colour**, in WGA order (blue, pink, yellow, green, goldenrod, buff, salmon, cherry). Text typed during a revision carries its colour (underlined in the editor). In the PDF, changed lines get a `*` in the right margin, changed pages are headed by their revision and date, the title page lists the revisions, and "only the revised pages" prints what a production sends out.
  - **Locked pages and scene numbers**: every screenplay paragraph gets a lasting id; the lock records which paragraphs start each page and the order of scenes. Afterwards new scenes are 12A, 12B (A1 before the first), cut scenes stay as OMITTED, text that no longer fits page 23 goes to 23A, an emptied page prints as OMITTED, and the paper size stays the locked one.
  - **Screenplay DOCX** in the same layout (Courier, 1.5 in margin, cues and dialogue by indent, page numbers from page 2). Word repaginates, so revision stars and locked numbers are in the PDF only.
- Still to do: deleted text marked as revised (today only added text is), Excalidraw as an alternative frame editor.

## AI help with storyboards and drawings (10 December 2026)

Many writers cannot draw. The AI helps with the picture, never with the words, and always as a proposal to keep or discard.

1. **Shot list** (done in the prototype: "Suggest shots" in the storyboard, `src/ai/shots.ts`). From a screenplay scene the AI proposes shots: framing, camera move, duration and a one-line description taken from the script ("Long shot: the pier at dawn", "Close-up: Bruno does not look at her"). Each proposal is accepted into the storyboard or discarded; nothing is added on its own. The model answers with the number of a script line, never with text, and through a JSON schema (Ollama structured outputs); a kept shot remembers who proposed it (`by`). Without a local model assigned to storyboards, simple rules (establishing shot, then shot / reverse shot between speakers) show how it works. With gemma4:12b on an M-series Mac a five-line scene takes about 40 seconds.
2. **Editable sketches.** For each shot (done: a small set of marks, figure, bust, line, rect, circle and arrow in the 160 × 90 frame, `src/storyboard/sketch.ts`, turned into ordinary pencil strokes) and, still to do, for drawings in novels ("the floor plan of the tobacconist's with the counter and the back room"), the AI answers with Excalidraw elements: boxes, lines, stick figures, arrows for movement, labels. The result is a rough board the writer moves, fixes and draws over, not a finished picture. A language model is enough, so it also works locally with Ollama.
3. **Reference images** (done 12 December 2026, Research › Reference picture, `src/components/ReferencePanel.tsx`). For mood, light and place, the image model chosen in Settings › Images (the same as for covers: OpenAI, Gemini, FLUX or Draw Things on the computer) makes a landscape picture from the writer's description, with no lettering. It is a proposal: kept, it goes to Research as a picture marked "made by <model> as a reference, not the author's work" (`aiBy` on the binder node, saved with the project), never into the text or a board. Logged as the sketch artist's work.

Every proposal is logged like the other AI roles (what, which agent, kept or not).

## Bridges to other creative tools (planned, 10 December 2026)

First as exports and imports in the open formats those tools already read; a plugin system comes later, when the formats are stable and there is demand (a plugin would then be a module with `export(project)` and `import(file)`, and in the desktop app it could also talk to running programs).

In order of value:
- **Animatic for editing**: the storyboard as images with durations in FCPXML and EDL, for DaVinci Resolve, Premiere and Final Cut.
- **Storyboarder** (Wonder Unit, open source, JSON): storyboards both ways.
- **Toon Boom Storyboard Pro and Harmony** (XML): the bridge to animation.
- **Blender**: shots as scenes with Grease Pencil, for previsualisation and 2D animation.
- **Krita**: drawings as layered files to ink by hand.
- **Final Draft import** (.fdx), for writers who arrive with a script.

## Export (prototype, 5 December 2026)

Export (project menu or ⌘E) builds the real file in the browser and previews it before saving. Nothing is sent anywhere. Libraries: pdf-lib with fontkit, docx, fflate (all MIT); fonts embedded in PDFs are Courier Prime and Literata (OFL).

**The writer chooses the layout**, and the engines follow it exactly: they never stretch lines, squeeze margins or change the paper to make text fit. The layout is saved in the project (`project.json` → `settings.printLayout` / `settings.epubLayout`), see `src/export/layout.ts`.

- Print (PDF and DOCX share it): page size (A4, Letter, A5, B format, 14 × 21, 13 × 20, pocket 12 × 19, 6 × 9 in, or any size), margins and mirrored margins for facing pages, typeface (Literata, EB Garamond, iA Writer Quattro, Courier Prime, embedded in the PDF), size and leading, a fixed grid of characters × lines for monospace, left or justified, hyphenation (TeX patterns for Italian and English, `hyphen`, ISC), first-line indent or block paragraphs, no indent after headings and breaks, widows and orphans, chapters on a new page / right-hand page / run on, title drop, size, alignment and capitals, scene break mark, running heads (manuscript "Surname / TITLE / n" or book: author on the left, title on the right, none on chapter openings), page numbers (top right, top outside, bottom centre, bottom outside), title page, closing word.
- Starting points (presets): Cartella editoriale (A4, 30 × 60, Courier 12), Standard Manuscript Format (Shunn), Book 14 × 21, Pocket 12 × 19, A5, Reading copy. Changing anything makes the layout "custom".
- Ebook: typeface (the reader's own, or one of the four, embedded as WOFF), line height, left or justified, hyphenation, indented or spaced paragraphs, no indent after headings, drop cap, chapter title alignment, size and capitals, scene break mark. Text size always stays with the reader.

| Format | What it follows |
|---|---|
| Novel PDF / DOCX | the print layout above; in DOCX every line has an exact height, chapters on right-hand pages are odd-page sections, mirrored margins are set in Word's settings |
| Novel EPUB | EPUB 3.3 + EPUB Accessibility 1.1 metadata, and the ebook layout; one section per chapter (parts as `doc-part`), real headings, `<hr>` scene breaks, nav with toc and landmarks, NCX for old readers |
| Novel Markdown | chapters as headings, `* * *` breaks |
| Screenplay PDF | Industry format: Courier 12, 6 lines an inch, 1.5″ left margin, cues 3.7″, dialogue 2.5″ × 3.5″, parentheticals 3.1″; headings keep two lines with them, cues keep two lines of dialogue, speeches split with (MORE) / NAME (CONT'D); page numbers "2." from page 2; optional scene numbers; A4 or Letter |
| Screenplay FDX | Final Draft 8+ XML: element types, italics/bold, title page |
| Screenplay Fountain | Fountain 1.1 with title page keys `Title`, `Credit`, `Author` |
| Storyboard PDF | landscape, 3 × 2 shots, framing, move, seconds, description; sketches as vectors, photos cropped to the frame |

Checked in the prototype: 30 lines and at most 60 characters on every page of a 34-page cartella (and 8,640 × 14,400 twips of text area in DOCX); 27 lines × 65 characters in Shunn; the 14 × 21 book opens chapters on right-hand pages after a blank back of the title page, with running heads and outside folios on facing pages.

EPUB validated in CI (`.github/workflows/epubcheck.yml`, December 2026): `src/export/epubcheck.test.ts` builds three EPUBs from the sample project:
- one with the reader's font;
- one with a cover, the Literata font embedded and a drop cap;
- an essay with footnotes and bibliography in Garamond.

W3C epubcheck 5.4.0 then checks them, and any error or warning fails the run.

Still to do: PDF/A for archives, the screenplay in DOCX, the desktop save dialog instead of a download.

## Covers (12 December 2026)

Book › Cover. The writer's picture, one made by an image model, or none; the words set in the book's typefaces (`src/cover/`).

**Two outputs.**
- **Ebook front**: 1,600 × 2,560 px JPEG, KDP's ideal size. It also goes into the EPUB (`cover-image`, a cover page before the title page, `accessMode visual` with alt text).
- **Print spread**: back, spine and front with 0.125 in (3.2 mm) bleed, drawn at 300 dpi into a PDF of the exact size, with TrimBox and BleedBox set. The back cover keeps a white area for the barcode, as printers ask.

**Measured per platform** (`src/cover/spec.ts`, from their own documentation, checked 12 December 2026). Pages and trim come from the book's print layout (Export › PDF), so the spine follows the text.

| | Spine | Text on the spine | Barcode area |
|---|---|---|---|
| Amazon KDP | pages × 0.002252 in (white), 0.0025 (cream), 0.002347 (colour) | from 79 pages | 2 × 1.2 in, 0.25 in from the edges |
| IngramSpark | from its calculator: it publishes no paper thickness, the writer copies the width | from 48 pages | 1.75 × 1 in |
| Lulu | pages ÷ 444 + 0.06 in | over 80 pages | not stated; KDP's, the larger |

Page counts are rounded up to even. Under 300 dpi the panel warns that the picture may print soft.

**The cover illustrator** (`src/ai/coverArt.ts`). The writer picks who draws in Settings › Images:

| Provider | Cost | Notes |
|---|---|---|
| OpenAI Images (`gpt-image-2.6-*`) | paid, GPT key | works from the browser; base64 answer |
| Gemini images ("Nano Banana", `/v1beta/interactions`) | paid only: no free tier for images | refuses browser calls: desktop app |
| FLUX (Black Forest Labs) | paid, own key | asynchronous (poll until Ready); refuses browser calls: desktop app |
| On the computer: Draw Things, Forge, Automatic1111 | free, nothing leaves the computer | Automatic1111 API, `http://127.0.0.1:7860` by default |

- The prompt always says: no text, letters, logos; calm space for the title. Image models misspell letters, and the book's words are the writer's.
- Model names are defaults the writer can overwrite: they change every few months (`gpt-image-1` and Imagen were shut down in 2026).
- The desktop app sends these calls through the Tauri HTTP plugin (`src/desktop/http.ts`), limited to the hosts listed in `src-tauri/capabilities/default.json`.
- **KDP disclosure.** KDP asks to declare AI-generated content, and says it includes "cover and interior images and artwork", even after edits. When the kept picture is AI-made and the platform is KDP, the panel reminds the writer; the AI log and the certificate record it (role "cover").

**Still to do.**
**Done for print (12 December 2026).**
- **IngramSpark gets a PDF/X-1a:2003** (`printCoverPdf(…, { cmyk: true })`): PDF 1.4, one CMYK image, no transparency, output intent "CGATS TR 001" (U.S. Web Coated SWOP), trim and bleed boxes, document ID. RGB becomes CMYK with grey component replacement and total ink kept within 240%, Ingram's limit; there is no ICC transform, so a proof copy shows the true colours. Checked with Ghostscript (`inkcov`, rendering). KDP and Lulu keep the RGB PDF they ask for.
- **ISBN barcode** (`src/cover/ean13.ts`): EAN-13 from the print ISBN, at 100% (0.33 mm modules, quiet zones), black on the white area, readable digits above and below. Optional: KDP and Ingram can add their own. Checked by the browser's barcode reader.
- **Spine direction**: top to bottom, or bottom to top as on many Italian, French and German books.
- **The cover as the first page** of the PDF and DOCX exports (a reading copy); never in print interiors, which printers want without it.

Still to do: an ICC-based CMYK conversion; the interior PDF as PDF/X for IngramSpark (today a plain PDF with embedded fonts).

## Publishing (12 December 2026)

Book › Publish (`src/publish/`, `src/components/PublishPanel.tsx`).

**No automatic upload, by choice.** We checked the official documentation of every store:
- Amazon KDP, Kobo Writing Life, Draft2Digital and StreetLib have no public upload API: web forms only. KDP also limits uploads to 2 titles per format per week. Automating their websites would break their terms and put the writer's account at risk.
- Google Play Books takes ONIX feeds from a server the publisher hosts. Apple Books takes deliveries through its Transporter tool. PublishDrive has a distribution API, still to confirm with them. Lulu has a Print API, but for printing and shipping orders, not for publishing to its store.

**What Nonpaper does instead: one package per store**, a ZIP with the files under plain names, a README with the steps, and "book details" ready to paste (title, subtitle, author, language, ISBN, keywords, categories, description, the answer to KDP's AI question).

| Store | Files |
|---|---|
| Amazon KDP | EPUB, ebook cover JPG, interior PDF, full cover PDF |
| IngramSpark | the same; it asks for PDF/X in CMYK, which we do not make yet: the README says so |
| Lulu | interior PDF, full cover PDF |
| Other ebook stores (Draft2Digital, StreetLib, Kobo, Google Play, Apple) | EPUB, ebook cover JPG |

Before packing, the panel checks what a store would refuse: missing author or description, more than 7 keywords on KDP, an ISBN with a wrong check digit, an interior still laid out as a manuscript (A4/Letter), IngramSpark without the writer's own ISBN, no cover yet. Store details are saved with the project (`settings.publish`). The description is the writer's; if empty, the back-cover text.

**Later: web search for more research agents** (API facts checked on 12 December 2026). DeepSeek has server-side tools (`deepseek_web_search`, `deepseek_read_url`, citations in `annotations`); Qwen has `enable_search`, but lists no sources in OpenAI-compatible mode; Kimi is retiring its built-in `$web_search` in favour of `/v1/tools/search`.

**Blogs and social** (done 12 December 2026, `src/integrations/posting.ts`, Book › Publish › Share). The writer's own text (an excerpt, an announcement; it starts from the store description or the back cover, never from the AI):
- **WordPress**: a *draft* through the REST API (`/wp-json/wp/v2/posts`), with an application password.
- **Ghost**: a *draft* through the Admin API, with a custom integration's Admin API key signed into a 5-minute HS256 token (`aud: /admin/`, `Accept-Version: v5.0`).
- **Mastodon**: a public post (`/api/v1/statuses`, token with `write:statuses`), 500 characters.
- **Bluesky**: a post through the AT Protocol (`createSession` with an app password, then `createRecord`), 300 graphemes, links marked as facets in UTF-8 bytes.

Blogs only get drafts, published by the writer from their site; social posts go out at once, so the button asks to confirm. WordPress and Ghost often refuse browser calls (CORS): they work in the desktop app, whose HTTP plugin may now reach any https address, since blogs and Mastodon servers are the writer's own. Tested against the documented request shapes (the Ghost token is checked with Node's HMAC); not yet against live accounts. Substack, Medium, Instagram and X are closed, paid or deprecated.

## Connections: Kindle, Calibre, Zotero (12 December 2026)

- **Send to Kindle.** Amazon has no public API: only e-mail (to the device's @kindle.com address, from an approved sender; EPUB yes, MOBI no longer, 50 MB) or its web page. The desktop app writes the EPUB to a temporary folder, shows it in Finder and opens amazon.it/sendtokindle (amazon.com for English), where the writer drags it. The browser saves it and opens the page.
- **Calibre.** The desktop app runs `calibredb add` (`src-tauri/src/handoff.rs`) and the book lands in the writer's library. While Calibre is open its library is locked: then the EPUB is opened with Calibre, which adds it from its own window. A Rust test adds a real EPUB with the installed `calibredb` to a throwaway library (calibre 8.10; its messages are translated, so an open Calibre window is detected by process, not by text). In the browser the EPUB is saved, to open with Calibre.
- **Zotero** (`src/integrations/zotero.ts`), read only. Search the library from Research › Zotero, then add a reference as a research note (bibliography entry, abstract, link) or copy its citation, in the CSL style the writer chooses. Two sources:
  - Zotero 7+ on the computer, through its local API at `localhost:23119`, which needs "Allow other applications…" in Zotero's settings;
  - zotero.org, with the user ID and a read-only key.

  **Cite** puts the work at the cursor of the open text: a footnote in note styles, the citation in brackets in author–date styles (see "Essays: notes and citations").

## The AI at work, and tools without AI (12 December 2026)
- **Proofreader** (local Ollama, structured output): typos, accents, grammar, punctuation and name consistency, read in chunks. A finding is kept only if its text appears verbatim in the scene. **Anachronisms** use the scene's year and places. **Repetitions** (echoes, -mente adverbs, the writer's own tics from Settings) run with no AI. Findings are marks for the session only: they are never saved into the text.
- **Advisor** (local, streaming): four readers (strict editor, beta reader, continuity, dialogue). It never rewrites, answers in at most 150 words and quotes with «». It reads cards, places and timeline only if the writer ticks the box.
- **Researcher**: cloud agents with the writer's own key (Claude with web search, Gemini with Google Search, GPT with web search, Perplexity, DeepSeek, Qwen, Kimi), plus **Your manuscript**: BM25 over the project's paragraphs, answered by the local model with links that open the passage. Known limit: in the desktop app some providers may be blocked by CORS until requests go through plugin-http.
- **Continuity** (the Book view): the local model notes facts about each person scene by scene. Only clear-cut facts are compared (eyes, hair, job, family) and the model must give a yes/no verdict per group. Ages are computed in code from birth dates and scene dates.
- **Characters from the text**: proper names without a card, proposed with the sentences that mention them; a kept proposal becomes a card made only of the writer's own sentences.
- **AI log** (`ai-log.json`): every proposal, by which model, and what the writer decided. It feeds the **authorship certificate** (PDF with a SHA-256 fingerprint of the manuscript).
- Without AI: **scene versions** with word diff and restore (a safety copy is taken first), **search and replace** across the project (⌘⇧F, text only, titles untouched), **read aloud** (system voices), **book rhythm** (words, words per sentence and dialogue per scene, with a table view), **submissions** tracker, **the drawer** (lock the scenes for 7–42 days) and the **galley proof** (Garamond, justified, hyphenated, read-only).
- **Scene strip**: place picker, moon phase, sunrise and sunset (local solar time), historical weather on click (Open-Meteo archive, from 1940 only) and the age of the characters mentioned.
- New files in `.non`: `versions.json`, `ai-log.json`, `submissions.json`.

## Essays: notes and citations (12 December 2026)

- **Essay** is a third project type in New project. It is prose with notes and a bibliography; notes also work in a novel, since types can be mixed.
- **Footnotes** (`src/editor/notes.ts`): ⌘⌥F (Ctrl+Alt+F) or the button at the foot of the sheet puts a note at the cursor. Its number is its place in the scene, and its text is written at the foot of the sheet, as on a printed page. Clicking a number goes to its note; Enter or Escape goes back to the text. Notes are plain text.
- **Citations** from Zotero (Research › Zotero › Cite), in the CSL style chosen in Settings: a footnote with the citation in note styles (Chicago notes), "(Rossi 2020, 12)" in the text in author–date styles (APA, MLA). Either way the work joins `references` in `project.json` (title, citation, bibliography entry, by Zotero key), and only cited works make the bibliography.
- **Saved** as Pandoc inline notes, `^[text]`, so the Markdown stays readable and converts with Pandoc; a note that cites a work keeps its key as a small `<sup data-note data-cite>` tag, and an in-text citation as `<span data-cite>`.
- **Export**: DOCX has Word's own footnotes and closes with the bibliography (hanging indent). PDF and EPUB put the notes at the end of each chapter, numbered from 1 in each chapter, then the bibliography; in the EPUB each number links to its note and back (`doc-noteref`, `doc-backlink`). Markdown keeps `^[text]` and ends with the bibliography.
- Later: footnotes at the bottom of each PDF page, and italics inside notes.

## Sync between devices (12 December 2026)

A `.non` project is plain files, so it travels with any shared folder: iCloud Drive, Dropbox, OneDrive, Syncthing. Nonpaper adds what those services cannot know (`src/project/format.ts`, `src/project/device.ts`):
- **Only what changed is written.** The save state keeps each text file as Nonpaper last wrote or read it (`known`); an unchanged file is not written again, so the sync service only moves real changes.
- **Changes from other devices are read in.** When the window comes back and every 15 seconds, files that differ from what this device knows were changed elsewhere; if nothing here waits to be saved, the project is read again, staying on the same item with the cursor where it was ("Updated with changes made on another device").
- **Nothing is lost when both change the same file.** Before writing, the save reads the file: if another device changed it meanwhile, this device's text is written and the other one is kept, as a version of the item ("From the other device", in Versions, to compare or restore), or, for a file that is not an item's text, in `conflicts/<time>-<file>`.
- **Presence.** Each open device writes only its own `devices/<id>.json` (name and last sign of life, every 30 seconds; removed on closing), so shared folders never clash over it. The status bar shows "Also open on: …" for devices seen in the last 90 seconds. The device's name is set in Settings › Connections.
- Opening and saving again writes nothing (tested), so two devices never echo each other's saves. Rebuilt files (`script.fountain`) are never a conflict.
- Checked in the browser with two windows sharing one folder: a change made in one appears in the other; a change on disk made while the other was typing became a version. Not yet tried with a real sync service between two computers, where files may arrive late or half-written (a half-written presence file is skipped; a half-written text would be read as a change and kept as a version on the next conflict).

## Spelling without AI (12 December 2026)

The proofreader's AI is optional; spelling is not. **Spelling** (Revision › Proofs, `src/text/spelling.ts`) works for everyone, offline, with no model:
- **Hunspell**, the engine of LibreOffice and Firefox, compiled to WebAssembly (`hunspell-asm`, MIT), with LibreOffice's dictionaries: Italian (`dictionary-it`, GPL-3.0, compatible with Nonpaper's AGPL-3.0) and English (`dictionary-en`, MIT and BSD). Loaded only when first used: about 70 ms for Italian; a suggestion takes about 60 ms. (`nspell`, the pure-JavaScript port, was tried first: it took more than five minutes to load the Italian dictionary.)
- Every unknown word is a correction to accept, with the best suggestion and up to three others in the note, or a note to look at when there is none. "Let it be" adds the word to the personal dictionary, and its other marks in the scene go too.
- Left alone: the personal dictionary, the project's names (characters, places, every title in the binder), acronyms and screenplay capitals, an elision before a name or acronym («all'ANAS»). Typographic apostrophes are checked as straight ones and corrected in kind.
- It knows spelling, not grammar: «un'altro» is marked, but the suggestion is «un'altra», not «un altro». Grammar stays with the AI proofreader; LanguageTool (LGPL, local server) could do it without AI later.
- Vite uses the CommonJS build of `hunspell-asm` (alias in `vite.config.ts`): its ES build calls the Emscripten runtime as a namespace. Checked in the production build.
- Other languages need their dictionary; until then the check says so.

## Distribution without Apple or Microsoft certificates (12 December 2026)

Nonpaper is non-profit and will not pay for a developer certificate.
- **Signing.** The desktop builds are ad-hoc signed on Mac (`signingIdentity: "-"`), so macOS shows the usual "unidentified developer" step ("Open Anyway"), not "damaged".
- **Releases.** Pushing a `v*` tag builds every system. The release stays a draft while the files upload, then the `publish` job makes it public.
- **Website.** It asks GitHub for the latest release and shows a button for the visitor's system, with the other systems as links. On a Mac the button picks Apple Silicon or Intel where the browser says which, otherwise Apple Silicon. Without a release the box stays hidden.
- **Updates.** An unsigned app cannot replace itself safely without its own update keys, so the app only tells the writer. At most once a day, `src/desktop/updates.ts` asks GitHub for the latest release, and the status bar offers "Download" or "Skip this version". Tauri's updater, with a free key pair of our own (no Apple), could later install updates in place.

## The project as one document on the Mac (13 December 2026)

A `.non` project is a folder of plain files. On the Mac the app now declares it as a package type (`org.nonpaper.project`, conforming to `com.apple.package`), so the Finder shows it as one document with the app's icon. "Show Package Contents" still opens the files. Windows and Linux keep showing a folder.
- **Opening.** The Open window on the Mac chooses a `.non` like a file. A double-click in the Finder, or a drop on the Dock icon, opens the project: the Rust side keeps the paths macOS sends, even before the page has loaded, until the page asks for them (`src-tauri/src/opened.rs`).
- **Checked:** `NSWorkspace.isFilePackageAtPath` is true for a `.non` once the app is registered, false for a plain folder.
- **Not yet checked:** the double-click on a real project.
- **The binder's "Research" section is now "Materials".** The research panel, where the agents look for sources, keeps the name "Research". The folder inside the project is unchanged.

