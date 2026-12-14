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
  media/                           photos and PDFs, with their highlights next to them
```

- On macOS it is registered as a document package: it shows as a single file with the N icon and opens on double-click (Show Package Contents reveals the folder).
- On Windows and Linux it is a normal folder whose name ends in `.non`.
- Text is plain Markdown, so the novel stays readable with any editor and works with Git, Dropbox, iCloud and future sync. Nobody is locked in.
- Storyboard photos are image files in `media/storyboard/<shot>.<ext>`; the `.storyboard.json` keeps only their path.
- Implemented in the web prototype (`src/project/format.ts`): autosave about a second after each change, reopening of the last project on start, “Save this project…” for the sample. Text is converted HTML ⇄ Markdown with turndown and marked (both MIT). Photos and PDFs are written once; files of renamed or deleted items are removed. Safari and Firefox lack the File System Access API: they get saving with the desktop app (Tauri).
- **Screenplays** (`"kind": "screenplay"` in `project.json`): each scene is a `.fountain` file instead of `.md`, the shots of a scene sit next to it as `<scene>.storyboard.json` (sketches stored as vector strokes in a 160×90 frame, photos inline), and `script.fountain` holds the whole script with a title page, rebuilt on every save, so it opens directly in Highland, Fade In, Slugline or Final Draft.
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
