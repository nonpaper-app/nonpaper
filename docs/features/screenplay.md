# Screenplay and storyboard

Code: `src/screenplay/`, `src/storyboard/`, `src/ai/shots.ts`.

## Screenplay and storyboard

- A project is a **Novel** or a **Screenplay**, chosen in New project; both samples can be opened from the project menu to see the difference.
- Screenplay editor: Courier Prime, industry layout; elements Scene heading, Action, Character, Parenthetical, Dialogue, Transition. Enter moves to the element that usually follows, Tab / Shift-Tab cycle the element, typing `INT. ` / `EXT. ` / `EST. ` makes a scene heading and an all-caps line ending in `:` a transition. Character cues complete from the Characters section (`bru` + Enter → `BRUNO`). A new scene heading inside a scene splits it: a new scene appears in the binder, named after its heading. The status bar estimates pages and minutes (≈ 55 lines a page, a page a minute).
- Storyboard: a view next to Page, per scene. Each shot has a 16:9 frame to sketch in freehand (mouse, pen or finger) or a photo, framing (extreme long … POV), camera move, duration in seconds and a description, which can be taken from a line of the script. Shots can be reordered. The Animatic plays the shots for their duration with a proportional timeline.
- **Production drafts** (done 12 December 2026, `src/screenplay/production.ts`):
  - **Dual dialogue**: a cue marked "Dual" speaks with the one before; Fountain `^`, Final Draft `<DualDialogue>`, two columns in the PDF and a borderless table in the DOCX.
  - **Revisions in colour**, in WGA order (blue, pink, yellow, green, goldenrod, buff, salmon, cherry). Text typed during a revision carries its colour (underlined in the editor). In the PDF, changed lines get a `*` in the right margin, changed pages are headed by their revision and date, the title page lists the revisions, and "only the revised pages" prints what a production sends out.
  - **Locked pages and scene numbers**: every screenplay paragraph gets a lasting id; the lock records which paragraphs start each page and the order of scenes. Afterwards new scenes are 12A, 12B (A1 before the first), cut scenes stay as OMITTED, text that no longer fits page 23 goes to 23A, an emptied page prints as OMITTED, and the paper size stays the locked one.
  - **Screenplay DOCX** in the same layout (Courier, 1.5 in margin, cues and dialogue by indent, page numbers from page 2). Word repaginates, so revision stars and locked numbers are in the PDF only.
- Still to do: deleted text marked as revised (today only added text is), Excalidraw as an alternative frame editor.

## The kinds of script (15 December 2026)

A script project is one of: **film** (above), **stage play**, **monologue** (dramatic or comic), **radio and podcast**, **comic book**. Chosen in New project, changed later from the menu in the bar above the page. The project kind stays `"screenplay"`; `settings.scriptFormat` (absent: film) and `settings.scriptTone` say which. Code: `src/screenplay/formats.ts` (elements offered, what Enter and Tab do), `src/export/scriptLayout.ts` drawn by `scriptPdf.ts` and `scriptDocx.ts`.

- They share the same elements under different names: an action is a stage direction in a play, a sound on the radio; a transition is lights and curtain, or music. Film keeps the storyboard, dual dialogue, revisions and locked pages for itself; scene headings and transitions are recognised while typing only in a film.
- **Stage**: Enter goes from a line to the next name; on an empty line it writes a direction. Export in English with centred names and indented directions in brackets, in Italian with the name in bold at the start of the line and directions in italics. Folders are acts, each on a new page. The list of characters, in order of appearance, follows the title page.
- **Monologue**: text and directions in brackets, no names. The status bar shows how long it lasts (130 words a minute, two seconds a direction), and so does the title page. A new project gets a guide note in Materials, different for dramatic and comic: questions to answer, never lines to use (`scriptGuide` in the translations).
- **Radio**: numbered lines, names in a column, sound and music in underlined capitals; duration as above.
- **Comic**: a scene of the binder is a comic page. The `panel` element holds the panel's description; its number is automatic and starts again on every page, and an empty panel still counts. Buttons add a caption or a sound effect. On export each comic page starts a sheet, with its number of panels, and the lettering is numbered within the page.
- **Fountain** for all. Panels are sections (`### description`, read as panels only in a comic). A monologue has no names, which Fountain needs for dialogue, so its text is plain paragraphs and its directions lines in brackets; `@`, `!` and a leading `\` mark what would be ambiguous. FDX for film and stage only.
- Samples: a short play, a comic monologue and two comic pages (`scriptSamples` in `src/data/sampleScreenplay.ts`).

## The writer's own formats (15 December 2026)

"Your formats" in the menu above the page opens an editor (`src/components/ScriptFormatDialog.tsx`, `src/screenplay/own.ts`). A format starts from one of the five and sets, for each element: its name, the indents (percent of the line), alignment, capitals, bold, italics, underline, brackets, blank lines before, words written before it (`#` is its number in the scene) and what Enter creates next. Also: the font, a new page for each scene, which elements are used and in what order (the order of Tab), what a new scene opens with, and what Enter on an empty line does.

- Kept in the project: `settings.ownScripts`, and `settings.ownScript` for the one in use. `scriptFormat` stays the format it starts from, so Fountain, the length in the status bar and an older Nonpaper still work. Deleting it changes no text.
- The page uses generated CSS (`ownCss`), PDF and DOCX use `ownBlocks` in `scriptLayout.ts`, from the same numbers. Saved to a JSON file and loaded from one; values are checked and kept within bounds.
- Elements cannot be invented: a format renames and restyles the seven there are, which is what Fountain can write. The panel is only in formats that start from the comic.
- A format that starts from film has no dual dialogue, coloured revisions or locked pages in its layout: their buttons are hidden while it is in use.

## AI help with storyboards and drawings

Many writers cannot draw. The AI helps with the picture, never with the words, and always as a proposal to keep or discard.

1. **Shot list** (done in the prototype: "Suggest shots" in the storyboard, `src/ai/shots.ts`). From a screenplay scene the AI proposes shots: framing, camera move, duration and a one-line description taken from the script ("Long shot: the pier at dawn", "Close-up: Bruno does not look at her"). Each proposal is accepted into the storyboard or discarded; nothing is added on its own. The model answers with the number of a script line, never with text, and through a JSON schema (Ollama structured outputs); a kept shot remembers who proposed it (`by`). Without a local model assigned to storyboards, simple rules (establishing shot, then shot / reverse shot between speakers) show how it works. With gemma4:12b on an M-series Mac a five-line scene takes about 40 seconds.
2. **Editable sketches.** For each shot (done: a small set of marks, figure, bust, line, rect, circle and arrow in the 160 × 90 frame, `src/storyboard/sketch.ts`, turned into ordinary pencil strokes) and, still to do, for drawings in novels ("the floor plan of the tobacconist's with the counter and the back room"), the AI answers with Excalidraw elements: boxes, lines, stick figures, arrows for movement, labels. The result is a rough board the writer moves, fixes and draws over, not a finished picture. A language model is enough, so it also works locally with Ollama.
3. **Reference images** (done 12 December 2026, Research › Reference picture, `src/components/ReferencePanel.tsx`). For mood, light and place, the image model chosen in Settings › Images (the same as for covers: OpenAI, Gemini, FLUX or Draw Things on the computer) makes a landscape picture from the writer's description, with no lettering. It is a proposal: kept, it goes to Research as a picture marked "made by <model> as a reference, not the author's work" (`aiBy` on the binder node, saved with the project), never into the text or a board. Logged as the sketch artist's work.

Model proposals are logged like the other AI roles (what, which agent, kept or not). Shots made by the built-in framing rules keep their own badge in the storyboard and stay out of the AI log.

## Bridges to other creative tools (planned)

First as exports and imports in the open formats those tools already read; a plugin system comes later, when the formats are stable and there is demand (a plugin would then be a module with `export(project)` and `import(file)`, and in the desktop app it could also talk to running programs).

In order of value:
- **Animatic for editing**: the storyboard as images with durations in FCPXML and EDL, for DaVinci Resolve, Premiere and Final Cut.
- **Storyboarder** (Wonder Unit, open source, JSON): storyboards both ways.
- **Toon Boom Storyboard Pro and Harmony** (XML): the bridge to animation.
- **Blender**: shots as scenes with Grease Pencil, for previsualisation and 2D animation.
- **Krita**: drawings as layered files to ink by hand.
- **Final Draft import** (.fdx), for writers who arrive with a script.
