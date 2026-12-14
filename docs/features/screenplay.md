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

## AI help with storyboards and drawings

Many writers cannot draw. The AI helps with the picture, never with the words, and always as a proposal to keep or discard.

1. **Shot list** (done in the prototype: "Suggest shots" in the storyboard, `src/ai/shots.ts`). From a screenplay scene the AI proposes shots: framing, camera move, duration and a one-line description taken from the script ("Long shot: the pier at dawn", "Close-up: Bruno does not look at her"). Each proposal is accepted into the storyboard or discarded; nothing is added on its own. The model answers with the number of a script line, never with text, and through a JSON schema (Ollama structured outputs); a kept shot remembers who proposed it (`by`). Without a local model assigned to storyboards, simple rules (establishing shot, then shot / reverse shot between speakers) show how it works. With gemma4:12b on an M-series Mac a five-line scene takes about 40 seconds.
2. **Editable sketches.** For each shot (done: a small set of marks, figure, bust, line, rect, circle and arrow in the 160 × 90 frame, `src/storyboard/sketch.ts`, turned into ordinary pencil strokes) and, still to do, for drawings in novels ("the floor plan of the tobacconist's with the counter and the back room"), the AI answers with Excalidraw elements: boxes, lines, stick figures, arrows for movement, labels. The result is a rough board the writer moves, fixes and draws over, not a finished picture. A language model is enough, so it also works locally with Ollama.
3. **Reference images** (done 12 December 2026, Research › Reference picture, `src/components/ReferencePanel.tsx`). For mood, light and place, the image model chosen in Settings › Images (the same as for covers: OpenAI, Gemini, FLUX or Draw Things on the computer) makes a landscape picture from the writer's description, with no lettering. It is a proposal: kept, it goes to Research as a picture marked "made by <model> as a reference, not the author's work" (`aiBy` on the binder node, saved with the project), never into the text or a board. Logged as the sketch artist's work.

Every proposal is logged like the other AI roles (what, which agent, kept or not).

## Bridges to other creative tools (planned)

First as exports and imports in the open formats those tools already read; a plugin system comes later, when the formats are stable and there is demand (a plugin would then be a module with `export(project)` and `import(file)`, and in the desktop app it could also talk to running programs).

In order of value:
- **Animatic for editing**: the storyboard as images with durations in FCPXML and EDL, for DaVinci Resolve, Premiere and Final Cut.
- **Storyboarder** (Wonder Unit, open source, JSON): storyboards both ways.
- **Toon Boom Storyboard Pro and Harmony** (XML): the bridge to animation.
- **Blender**: shots as scenes with Grease Pencil, for previsualisation and 2D animation.
- **Krita**: drawings as layered files to ink by hand.
- **Final Draft import** (.fdx), for writers who arrive with a script.
