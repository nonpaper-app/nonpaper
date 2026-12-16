# Nonpaper

*Paper, without the paper.* (In Italian: *Scrivi su carta. Senza carta.*)

Nonpaper is a free, open source writing environment for **novels, essays, articles and scripts**: film, stage, radio and comics.
Your research stays beside the page, from PDFs and photos to voice notes, videos and maps, and the same project takes you from the first note to a book ready to publish.
Your files stay on your computer, and the words stay yours: the AI is optional and never writes for you.

**Try it now in your browser:** [nonpaper-app.github.io/nonpaper](https://nonpaper-app.github.io/nonpaper/). A sample novel is already open: nothing to install, no account.

> **Status: early releases (0.x).** You can write, organise, save, import, export and prepare a book for publishing for real.
> The AI is optional: research uses your own API keys, proofreading and advice a local AI (see below). Expect rough edges,
> and keep a backup of anything you care about.

---

## What it is

- **A place to write, scene by scene.** The binder on the left holds the manuscript in parts and chapters, plus research, characters, places, maps and drawings. Open two documents side by side, keep versions of a scene, set a daily goal, or fill the screen with only the page.
- **Your story seen from above.** A board with index cards, an outline, a timeline with "What if…?" branches to try another path, and maps of who knows whom.
- **Research beside the page.** PDFs whose highlights become notes with the page number, photos, drawings, voice notes, and videos from a file, YouTube, Vimeo or Google Drive.
- **Real places, in their own time.** Put a place on the map and compare it with the map of the year your story is set in. A scene with a date and a place shows sunrise, sunset and the moon, and the weather from 1940 on.
- **Scripts too.** Film and series, stage plays, monologues, radio and comics, formatted as you type. For film and series, a storyboard for each scene and an animatic that plays the shots.
- **Essays and articles.** Footnotes, citations from Zotero with the bibliography made for you, and the house style of the publication you write for.
- **Tools that need no AI.** Offline spelling and synonyms, repeated words, names for characters and timed sessions.
- **Dictation.** Your system's own, or a speech model that runs on your computer.
- **Bring your work with you.** Import whole Scrivener projects, with a report of what did not come over, and manuscripts from Word, OpenDocument, PDF and Google Docs.
- **From manuscript to book.** Export to PDF, Word, OpenDocument, EPUB, Markdown, LaTeX, Fountain and Final Draft. Prepare the cover, with spine and ISBN barcode, and the files for Amazon KDP, IngramSpark, Lulu and the ebook stores.
- **Real files on your computer.** A project is an ordinary folder of Markdown, JSON, PDFs and images. Open it with any editor, back it up with any cloud folder, keep it under git.
- **Four looks**: Minimal, Editorial, Desk and Night (Night can switch on by itself in the evening). **In Italian and English.**

## What it is not

- **Not an AI that writes for you.** This is the one rule that does not move: the AI in Nonpaper never writes into your text. It can only:
  - **research**: ask several AI services the same question and save the answers with their sources;
  - **advise**: comment and ask questions, without rewriting;
  - **proofread**: propose corrections that you accept or reject one by one;
  - **sketch**, for people who cannot draw: propose storyboard shots with rough sketches, pointing at your own lines and never writing new ones;
  - **illustrate the cover**: make a picture for it, never its words (title, author and back-cover text are yours).

  There is no "continue writing", no "rewrite in the style of…", no "generate a scene", and there will not be.
- **Not a cloud service.** No account, no subscription, no server holding your work. Your projects stay on your computer.
- **Not finished.** It is young (see *Status* above).
- **Not a word processor for everything.** It is made for books, essays, articles and scripts, not for letters, invoices or CVs.

---

## Getting started (no technical knowledge needed)

### Option 1: in the browser

1. Open [nonpaper-app.github.io/nonpaper](https://nonpaper-app.github.io/nonpaper/) and click **Try it in the browser**.
2. The sample novel *The Lighthouse Keeper* opens. Look around: click the scenes on the left and the views at the top (Page, Board, Timeline…).
3. To start your own book, click the title at the top left → **New project**, and choose an empty folder on your computer. From then on Nonpaper saves into that folder by itself, about a second after every change.

The browser version needs **Chrome, Edge or Arc**. Safari and Firefox cannot save to a folder on your computer, so use the app instead.

### Option 2: the app for Mac, Windows or Linux

1. Go to the [latest release](https://github.com/nonpaper-app/nonpaper/releases/latest) and download the file for your computer:
   - **Mac**: the `.dmg`. Take `aarch64` for Apple Silicon (M1, M2, M3, M4…) and `x64` for older Intel Macs. Not sure? Apple menu → About This Mac.
   - **Windows**: the `-setup.exe` (or the `.msi`).
   - **Linux**: the `.deb` for Ubuntu, Debian and Mint, or the `.AppImage` for everything else.
2. Install it as usual. The app is **not signed yet**, so the first time your computer will be suspicious:
   - **Mac**: open the `.dmg` and drag Nonpaper into Applications. Open it: macOS refuses. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. If it says the app "is damaged", open Terminal, paste `xattr -cr /Applications/Nonpaper.app`, press Enter and try again.
   - **Windows**: if a blue "Windows protected your PC" window appears, click **More info** → **Run anyway**.
   - **Linux**: for the AppImage, right-click → Properties → Permissions → "Allow executing file as program", then double-click it.
3. You only have to do this once.
4. When a new version comes out, the app says so at the bottom of the window, with a link to download it. It checks GitHub at most once a day and sends nothing about you.

### Where are my files?

In the folder you chose when you created the project. Its name ends in `.non` (for example `My novel.non`), and your text is inside as ordinary files:

```
My novel.non/
  project.json          the binder: what is where, titles, settings
  manuscript/           your scenes, one Markdown file each, in part and chapter folders
  research/  characters/  places/
  drawings/             drawings (Excalidraw)
  media/                PDFs and photos
```

To make a backup, copy the folder. To work on two computers, keep it in iCloud Drive, Dropbox, OneDrive or Google Drive.

### Optional: an AI that runs on your computer

Nonpaper can use **Ollama**, a free program that runs AI models on your own computer: nothing you write is sent anywhere.

1. Install Ollama from [ollama.com](https://ollama.com) and open it like any app.
2. In Nonpaper, open **Settings → Local AI**. Nonpaper finds Ollama by itself and lists the suggested models: click **Download** next to one. It is several gigabytes, so use a good connection.
3. When the download ends, the model is assigned to the proofreader, the advisor and the storyboard. Click **Try it** next to the proofreader to see it work.

A recent computer with 16 GB of memory is enough for the suggested model; with 8 GB, choose the light one.

---

## For developers

You need [Node.js 22](https://nodejs.org) and pnpm (`corepack enable` gives you the right version). For the desktop app you also need [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system.

```
pnpm install
pnpm dev          # web app on http://localhost:5199 (Chrome, Edge, Arc)
pnpm desktop      # desktop app (Tauri)
pnpm test         # tests (vitest)
pnpm typecheck    # type check
pnpm site         # builds the website and the web app into dist-site/
```

- Read [AGENTS.md](AGENTS.md) for the rules of the codebase (they apply to people too) and [docs/VISION.md](docs/VISION.md) for the design and what is planned; [docs/README.md](docs/README.md) maps the feature docs.
- Where things are:
  - `src/components/` is the interface;
  - `src/project/format.ts` is the `.non` format;
  - `src/export/` holds the exports;
  - `src/ai/` is the AI;
  - `src/i18n/locales/` holds all interface text (never write it in code);
  - `src-tauri/` is the desktop shell;
  - `site/` is the website.
- **Releasing the app:** push a version tag (`git tag v0.1.0 && git push --tags`). The Desktop workflow builds the app for Mac (Apple Silicon and Intel), Windows and Linux and attaches it to a draft release, which you publish by hand. Keep the version in `src-tauri/tauri.conf.json` in step with the tag.
- The website is published on GitHub Pages at every push to `main`.

## Contributing

Contributions are welcome: code, translations, bug reports, ideas. Every commit must be signed off (`git commit -s`, the [DCO](CONTRIBUTING.md)). AI tools are allowed with an `Assisted-by:` trailer: read [CONTRIBUTING.md](CONTRIBUTING.md) first.

### AI assistance

Nonpaper is written by its author with the help of AI tools, named in the commits they helped with:

- `Assisted-by: Claude Code`
- `Assisted-by: Codex`

## License

[AGPL-3.0](LICENSE). You can use, study, change and share Nonpaper. If you share a changed version, or run it as an online service, you share its source code too.

## Trademarks

Scrivener is a trademark of Literature & Latte. Nonpaper is an independent project, not affiliated with or endorsed by them; the name appears only to say which projects Nonpaper can import. All other names belong to their owners.
