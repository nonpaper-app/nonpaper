# The `.non` project format and sync

Code: `src/project/format.ts`, `src/project/device.ts`; tests in `src/project/format.test.ts` (extend them when the format changes).

## The format

Decided on 4 December 2026. A project is a **folder ending in `.non`** (e.g. `Il guardiano del faro.non/`), like Scrivener's `.scriv` but readable without Nonpaper:

```
Il guardiano del faro.non/
  project.json                     binder structure, statuses, project settings
  manuscript/01-part-one/01-chapter-1/01-the-pier.md
  research/  characters/  places/  notes and cards in Markdown
  boards/  maps/  drawings/        sticky notes, concept maps, drawings (JSON / .excalidraw)
  media/                           photos, PDFs and videos, with their highlights next to them
  media/voice/                     the board's voice notes
  trash/                           items moved to the trash, until it is emptied
```

- On macOS it is registered as a document package: it shows as a single file with the N icon and opens on double-click (Show Package Contents reveals the folder).
- On Windows and Linux it is a normal folder whose name ends in `.non`.
- Text is plain Markdown, so the novel stays readable with any editor and works with Git, Dropbox, iCloud and future sync. Nobody is locked in.
- Storyboard photos are image files in `media/storyboard/<shot>.<ext>`; the `.storyboard.json` keeps only their path.
- Implemented in the web prototype (`src/project/format.ts`): autosave about a second after each change, reopening of the last project on start, “Save this project…” for the sample. Text is converted HTML ⇄ Markdown with turndown and marked (both MIT). Photos and PDFs are written once; files of renamed or deleted items are removed. Safari and Firefox lack the File System Access API: they get saving with the desktop app (Tauri).
- **Screenplays** (`"kind": "screenplay"` in `project.json`): each scene is a `.fountain` file instead of `.md`, the shots of a scene sit next to it as `<scene>.storyboard.json` (sketches stored as vector strokes in a 160×90 frame, photos inline), and `script.fountain` holds the whole script with a title page, rebuilt on every save, so it opens directly in Highland, Fade In, Slugline or Final Draft.
- A video link in Materials is a media item with a `url` and no file. Labels and keywords (`{id, name, color}`) live in `project.json` settings; each item keeps `label`, `keywords`, `compile: false` when left out of the book, and in the trash `trashedFrom` / `trashedIn` (section and folder to go back to).
- Comments and annotations stay in the Markdown as `<span data-comment=… data-comment-text=…>` and `<span data-annotation>`; lists with a marker other than the plain bullet or "1." stay as one-line HTML.
- `.non` is also used by two niche formats (nonogram puzzles, a 1994 *TIE Fighter* mouse settings file); neither is a practical conflict. `.nonpaper` was the unambiguous but longer alternative.

## One document on the Mac

A `.non` project is a folder of plain files. On the Mac the app now declares it as a package type (`org.nonpaper.project`, conforming to `com.apple.package`), so the Finder shows it as one document with the app's icon. "Show Package Contents" still opens the files. Windows and Linux keep showing a folder.
- **Opening.** The Open window on the Mac chooses a `.non` like a file. A double-click in the Finder, or a drop on the Dock icon, opens the project: the Rust side keeps the paths macOS sends, even before the page has loaded, until the page asks for them (`src-tauri/src/opened.rs`).
- **Checked:** `NSWorkspace.isFilePackageAtPath` is true for a `.non` once the app is registered, false for a plain folder.
- **Not yet checked:** the double-click on a real project.
- **The binder's "Research" section is now "Materials".** The research panel, where the agents look for sources, keeps the name "Research". The folder inside the project is unchanged.

## Sync between devices (12 December 2026)

A `.non` project is plain files, so it travels with any shared folder: iCloud Drive, Dropbox, OneDrive, Syncthing. Nonpaper adds what those services cannot know (`src/project/format.ts`, `src/project/device.ts`):
- **Only what changed is written.** The save state keeps each text file as Nonpaper last wrote or read it (`known`); an unchanged file is not written again, so the sync service only moves real changes.
- **Changes from other devices are read in.** When the window comes back and every 15 seconds, files that differ from what this device knows were changed elsewhere; if nothing here waits to be saved, the project is read again, staying on the same item with the cursor where it was ("Updated with changes made on another device").
- **Nothing is lost when both change the same file.** Before writing, the save reads the file: if another device changed it meanwhile, this device's text is written and the other one is kept, as a version of the item ("From the other device", in Versions, to compare or restore), or, for a file that is not an item's text, in `conflicts/<time>-<file>`.
- **Presence.** Each open device writes only its own `devices/<id>.json` (name and last sign of life, every 30 seconds; removed on closing), so shared folders never clash over it. The status bar shows "Also open on: …" for devices seen in the last 90 seconds. The device's name is set in Settings › Connections.
- Opening and saving again writes nothing (tested), so two devices never echo each other's saves. Rebuilt files (`script.fountain`) are never a conflict.
- Checked in the browser with two windows sharing one folder: a change made in one appears in the other; a change on disk made while the other was typing became a version. Not yet tried with a real sync service between two computers, where files may arrive late or half-written (a half-written presence file is skipped; a half-written text would be read as a change and kept as a version on the next conflict).

## Formatting in the Markdown files (14 December 2026)

What Markdown has is written as Markdown: `*italics*`, `**bold**`, `~~strikethrough~~`, `# headings`, `- lists`, `1. lists`, `> quotations`, `[links](…)`, `* * *` for a scene break. What it has not stays as HTML, which Markdown readers and Pandoc keep: `<u>`, `<mark>`, a paragraph with `style="text-align: …"`, and tables (one `<table>` line, since Markdown tables cannot hold several paragraphs in a cell).

Pictures in the text are files in `media/inline/<hash>.<ext>`, named by their content (the same picture used twice is one file), linked with a path relative to the text file (`![alt](../../media/inline/….png)`), so other Markdown editors show them too. In the editor they are data: URLs; `storeInlineImages` and `loadInlineImages` in `format.ts` convert. A picture no text uses any more is removed at the next save. Tested in `format.test.ts`.

## Project settings and items added on 15 December 2026

`project.json` settings: `statuses`, `labels`, `keywords` (lists of `{id, name, color}`), `goals`, `history` (`{date, start, end}` per day), `outline` (columns), `house` (house style). Items: `keywords`, `target`, `matter`, `bookmarked`, `related` (ids), `compile`, `trashedFrom`, `trashedIn`. `fields` (both the list in the settings and the values on an item), `icon`, `pos`. A folder with its own text has a `file`, `…/00-text.md`, before its children. All optional: older projects open as they were.

## Automatic backups (15 December 2026)

A zip of the whole `.non` folder, made 15 seconds after a project opens and then every four hours, each time only if a file changed since the last one. Kept outside the project: on the desktop in the app's data folder (`backups/<project>-<key>/`), on the web in the browser's private storage, so clearing the site's data deletes them. The newest 10 stay; Settings › Backups changes the number (stored on this computer, not in the project) or turns them off. From there a backup can be saved as a zip or opened as a new project: it never overwrites one.

- The texts are read together, and again if a save goes through meanwhile, so a backup belongs to one moment. Pictures, PDFs and videos are stored uncompressed, one at a time.
- A zip stays under 3 GB: beyond that the largest files stay out, and the list says "without the largest files".
- Presence files (`devices/`) and names starting with a dot are not included.
- On the desktop a project is recognised by its path: moved elsewhere, it starts a new list, and the old zips stay in the data folder.
- Code: `src/project/backup.ts`, `useBackups.ts`, `src/components/BackupsSection.tsx`. The Tauri file permissions gained `$APPDATA/backups` only, plus renaming inside it.

## Links to outside files and own script formats (15 December 2026)

- A node of kind `media` with `outside: { name, path? }` has no `file`: it links to a file left where it is (see [writing-tools.md](writing-tools.md)).
- `settings.ownScripts` and `settings.ownScript`: the writer's own script formats and the one in use (see [screenplay.md](screenplay.md)).
- `src/project/copyTo.ts` adds items to a project that is not open; `devices/` tells it whether one is. On the desktop the presence of other devices is read since 15 December 2026: the folder handle could not list files before.
