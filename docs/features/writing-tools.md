# Writing tools, templates, copying between projects

Done 15 December 2026. Nothing here uses AI, and nothing writes a line of the author's text.

## Writing tools

One dialog (`src/components/WritingTools.tsx`, logic in `src/tools/`), opened from the project menu and from "Tools" in the status bar.

- **Synonyms** (`thesaurus.ts`): offline, for the language of the manuscript. It starts from the selected word or the one the cursor is in; a click on a synonym puts it in its place (the writer's own choice, with the capitals of the word it replaces). Inflected words are looked up by their likely base form, with simple endings: irregular ones are not found. The synonym is not inflected.
  - Data: `public/thesaurus/{it,en}.bin` (gzip, 0.6 and 1.7 MB), fetched the first time they are needed, built by `scripts/thesaurus.mjs`. Italian: LibreItalia's thesaurus, GPL-3.0, which AGPL-3.0 §13 allows to combine; English: WordNet 2.1. Sources and licence texts: `public/thesaurus/LICENSES.md`.
- **Dictionary** (`dictionary.ts`): the Mac app opens the system Dictionary (`dict://`); elsewhere Treccani (Italian) or the English Wiktionary opens in the browser. Only on a click, and only the word goes in the address. The opener permission lists just these addresses.
- **Names** (`names.ts`): first name and surname for characters, from lists written for Nonpaper (no outside data). Italian, English, French, German and Spanish given names by period of birth (before 1930, 1930-1979, from 1980); Slovene, Greek and Arabic are not dated. The period starts from the story's year less thirty. Names already among the characters are left out. A name can be copied or added to Characters.
- **Words used** (`frequency.ts`): how often each word appears in the manuscript or in the open text. Common words are hidden unless asked for; each form counts by itself.
- **Session** (`sessionTimer.ts`): a timed session. What is left shows in the status bar; at the end, the words added to the manuscript meanwhile. It is not saved: closing the app ends it.

## Project templates

`src/project/templates.ts`, `src/components/TemplatesDialog.tsx`; "New from a template" and "Save as a template" in the project menu.

- A template keeps the structure, synopses, labels, keywords, own fields, statuses list, styles, layouts, house style and script formats. The writer chooses whether the scenes' texts, and what sheets, maps, drawings and media hold, go too. History, goals, cover, ISBN, references, versions, trash, plot cards and links to outside files never do; plotlines' names do.
- The writer's templates are on this computer (IndexedDB `nonpaper-templates`). They can be saved to a JSON file and loaded from one; a file cannot bring in paths, or addresses other than http(s).
- Seven are built in (three acts, hero's journey, mystery, short story, essay, article, film in eight sequences), in the translations under `templates.builtin`. Their cards ask questions and never suggest a line: a test checks it.

## Copying items to another project

`src/project/copyTo.ts`. The chosen items, with what is inside them, go to the same sections of another `.non` folder with texts, notes, post-its, boards, versions and media.

- Everything gets a new id. Related items and the place are kept only when they are copied too; plotlines are not. Statuses, labels, keywords and own fields meet by name; the missing ones are added, as are the text styles and cited works the texts use.
- A script's paragraphs become plain ones in a book; a book's become action in a script.
- Nothing there is overwritten: the copies are saved as a project in memory (`memoryFolder.ts`), then their files get free names. `project.json` is written last. If writing the new files fails they are removed. A failure in the very last step, the indexes, can leave copied files that the project does not list: they do no harm.
- Refused: the open project itself, one that any device has open (or had within the presence time), one saved by a newer Nonpaper, one whose indexes change while copying.

## Files left outside the project

`BinderNode.outside` (`{ name, path? }`, kind `media`): the project keeps a link, not the file. `src/media/outside.ts`, `src/components/OutsideView.tsx`, `src-tauri/src/outside.rs`.

- **Desktop**: the file opens in its own program. A path written in a project is not trusted, as the project may come from someone else: only files picked in the system dialog on this computer open. The dialog runs in Rust, which keeps the list in the app's data folder (`outside.json`), and refuses a path that now leads to another file. Only documents, pictures, sound and video are opened; any other kind is shown in its folder, never run. No Tauri permission was widened for this.
- **Web**: Chrome and Edge keep a handle to the file, in that browser. PDF, pictures, sound and video open in a tab; the rest is downloaded, since a page opened from a blob would run in Nonpaper's own address. Other browsers say it is not available.
- On another computer the item stays, and asks the writer to locate the file.
