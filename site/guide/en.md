# Nonpaper guide

Everything you need to get started, in the order you will need it. If something does not work as written here, [tell us on GitHub](https://github.com/nonpaper-app/nonpaper/issues).

## Installing

**In the browser** there is nothing to install: open [the web version](../app/?lang=en) in Chrome, Edge or Arc. Safari and Firefox cannot save to a folder on your computer, so use the app there.

**The app** for Mac, Windows and Linux downloads from the [home page](../). It is not signed by Apple or Microsoft (Nonpaper is a non-profit project), so the first time your system asks you to confirm:

- **Mac**: open the `.dmg` and drag Nonpaper into Applications. Open it: macOS blocks it. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.
- **Windows**: if "Windows protected your PC" appears, click **More info → Run anyway**.
- **Linux**: make the AppImage executable (right-click → Properties → Permissions), then double-click it. For Ubuntu, Debian and Mint there is also the `.deb`.

You only do this once. When a new version comes out, the app tells you at the bottom of the window, with a link to download it.

## Your first project

The app opens on a sample project, *The Lighthouse Keeper*: touch anything, changes are not saved.

To start your own: the **Project** menu (top left, on the title) → **New project**. Choose the title, the kind (novel, screenplay or essay) and the folder to keep it in, Documents for example. Nonpaper creates "Title.non" and from then on **saves by itself** after every change: there is no Save button. The status is at the bottom right.

**Already have a text?** The **+** next to Manuscript → **Import a manuscript** takes Word (.docx), LibreOffice (.odt) and PDF. Chapters and scenes come from the document's headings, or from lines such as "Chapter 3" and breaks such as `* * *`. Italics and footnotes are kept. You see a preview first, and nothing enters the project until you confirm. From Pages and Google Docs, download the text as Word.

To open a project again: **Project → Open a project…**. On a Mac a `.non` project looks like a single document: double-click it in the Finder to open it in Nonpaper.

## The binder

The left column holds the whole project, in sections:

- **Manuscript**: parts, chapters and scenes, in the order of the book.
- **Materials**: notes, PDFs and photos. Drag files here from your computer.
- **Characters** and **Places**: a card for each.
- **Maps**: who knows whom, linked ideas.
- **Drawings**: floor plans, sketches, drawings.

The **+** next to a section's name adds an item: in the Manuscript you choose scene, chapter or part. A new item opens with its name ready to type.

The **…** on each item renames it (double-click or F2 also work), moves it up or down, or deletes it. Deleting asks first; right after, **Undo** appears at the bottom.

## Writing

Each scene is a page. At the top are its title, synopsis and status (to write, draft, in revision, final); below, the text.

Top right, choose the mode:

- **Writing**: just you and the page. The AI stays out of the room.
- **Revision**: the right panel opens, with notebook, versions, research, advisor and proofs.

The bar at the bottom shows the words in the scene, in the manuscript, and the day's goal (set it in **Settings → Writing**). Settings also hold the page style and text size; the **Night** style can switch itself on in the evening.

**Versions**: in the right panel, save a scene as it is before rewriting it, and go back whenever you like.

**Dictation**: the microphone at the bottom of the page. It uses your system's dictation, or a model that runs on your computer (Settings → Dictation).

## Seeing the story from above

The views at the top:

- **Board**: a chapter's scenes as index cards, with sticky notes. Drag the cards to change the order.
- **Timeline**: the scenes on the date they happen, in plotlines. With **What if…?** you try another path without touching the manuscript, and adopt it if it works.
- **Maps**: who knows whom. Drag from the edge of one card to another to link them.
- **Places**: the map of all the project's places.
- **The book**: the manuscript laid out, as a reader will see it.

## Places and maps

Each place has its own card with a map. To say where it is:

- type an address or a name in the **Search** box over the map and press Enter;
- or paste coordinates, or a Google Maps or OpenStreetMap link;
- or click on the map.

The coordinates are under the map. If you have set the year of the story in Settings, **As it was in…** shows the historical map of those years.

In the **map of places** you can search for somewhere and make a new place there with **New place here**. In the desktop app you can also **save the area of the places in the project**: there the map works without a connection.

A scene linked to a place shows, at the top, sunrise, sunset and the phase of the moon on that day; for dates from 1940 on, the weather too.

## Screenplays

Choose **Screenplay** as the kind of project. As you type, the format falls into place: scene heading, action, character, dialogue. **Tab** and **Enter** move from one element to the next.

Each scene has a **storyboard**: shots drawn by hand or made from a photo, with the shot size and the lines. The animatic plays them in sequence. The script exports to PDF, Fountain, Final Draft and Word.

## Essays, notes and bibliography

In **Essay** projects, insert a footnote with **⌘⌥F** (Ctrl+Alt+F on Windows and Linux). Notes number themselves and are written at the foot of the sheet.

If you use **Zotero** (Settings → Connections), search for a reference from the panel and cite it in one click: the bibliography builds itself in the export.

## Research and advisor

In the right panel, in Revision mode:

- **Research**: ask several AI services the same question and compare their answers and sources. Save what you need to Materials.
- **Advisor**: a reader who comments on the scene, and never writes it for you.

They need keys for the services you choose (Settings → AI agents), or an AI running on your computer with [Ollama](https://ollama.com), free and without sending your text to anyone (Settings → Local AI). The AI never writes your text, and everything it does is recorded in the project's log.

## Proofreading

The **Proofs** panel, in Revision mode:

- **Spelling**: always works, offline and without AI, with LibreOffice's dictionaries. "Let it be" adds the word to your personal dictionary.
- **Proofread**: typos and slips, with the AI.
- **Anachronisms**: words and things that did not exist in the year of the story.
- **Repetitions**: repeated words and your pet words (list them in Settings → Proofreader). No AI here either.

Accept each mark or leave it: nothing changes until you decide.

## Exporting and publishing

**Project → Export…** prepares the manuscript as PDF, Word, EPUB, Markdown and, for screenplays, Fountain and Final Draft. You see a preview before saving.

**The book** prepares the edition: layout for print, a cover with spine and ISBN barcode, and the files for Amazon KDP, IngramSpark, Lulu and the ebook stores. You can send the EPUB to your Kindle, add it to Calibre, or post an excerpt to your blog (WordPress, Ghost) and social accounts (Mastodon, Bluesky).

## On more than one computer

Put the project in a synced folder (iCloud Drive, Dropbox, Google Drive, Syncthing) and open it on both computers. Nonpaper notices changes made on the other one, shows at the bottom when the project is open there too, and when two changes collide it keeps both: the other one becomes a version of the scene.

Give each computer a name in **Settings → Connections**.

## Your files

A project is a folder of ordinary files: text in Markdown, scripts in Fountain, boards and maps in JSON, photos and PDFs as they are. Open them with any program, keep them anywhere, back them up like any folder. On a Mac, to see them: right-click the project → **Show Package Contents**.

Nonpaper has no account and no server: your text stays on your computer, except when you send it to an AI service you chose.
