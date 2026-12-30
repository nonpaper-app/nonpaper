# Handoff

State of the work for the next agent session (Claude Code, OpenCode or others). Read `AGENTS.md` first: its rules are not repeated here. Update this file at the end of every session; delete the sections that are done.

Last updated: 21 December 2026.

- OpenRouter is available as a Research agent with price-sorted provider routing, prompt/output rate ceilings and a short output cap. Prompt caching is automatic only where the chosen model/provider supports it. The model ID is editable because availability and pricing change.

## Where things stand

- Released: **v0.1.2** (Mac, Windows, Linux), website with the guide and its animated contents.
- On `main`, after v0.1.2 and pushed: import from Word (`.docx`) and OpenDocument (`.odt`) — `src/import/{structure,docx,odt}.ts`, 5 tests in `src/import/documents.test.ts`. Out with v0.2.0.
- **v0.2.0 is tagged** (check that the release came out on GitHub): everything in `docs/decisions/scrivener-parity.md` is done except the rows left out on purpose. The small-screen layout of the app came after the tag: it is on the website, and in the next desktop release.
- The Google Drive connector and GitHub Models go out with it, **not yet tried with a real account** (below).

## The site's things to try

The home pages highlight voice notes, video, PDF highlights and historical maps in a bilingual section after the tour, linked from the opening. The guides explain how to add and revisit these materials. The image is a fictional period illustration of Trieste for the sample project.

`site/play.ts`, after the four looks on the home page: a scene as novel, film, play, radio and comic; the sky of a date and place; the house style at work on typed text; a book whose spine grows with its pages; names. It imports the app's own code (`astro.ts`, `houseStyle.ts`, `cover/spec.ts`, `names.ts`), bundled by `site/build.mjs` into `play.js`. Strings under `play` in `site/strings`. `pnpm typecheck` does not cover it.

## After v0.2.0

- **v0.2.1 released** on 29-30 December 2026, for macOS (Apple Silicon and Intel), Windows and Linux. The tagged build failed on Windows because two PDF export tests passed 5 seconds there; tests now get 30 seconds (`vite.config.ts`), and the Windows files came from a manual Desktop run on `main`, which uploads to the existing release. Since 30 December 2026 releases are signed for in-place updates (`docs/features/desktop.md`, Updates): the key is the secret `TAURI_SIGNING_PRIVATE_KEY`, kept by the owner; 0.2.2 is the first version that updates itself, so 0.2.x users download it once by hand. It carries the editor fixes from a writer's report (paragraph indent as a choice, typed sizes, "Use N for all the text"), PDF manuscripts, small screens, OpenRouter and Codex's PDF and publishing fixes.

- Import from Google Docs: the owner tried it with a real account on 15 December 2026 and it works; the picker key is in the repository's secrets.
- PDF as a manuscript rewritten (`src/pdf/manuscript.ts`): on the website at the next push, on the desktop in the next release. Tried on PDFs made for the purpose, not yet on the owner's.
- PDF manuscript import now accepts short documents with selectable text. Regression tests cover a one-line manuscript and pages with only a page number.

## Not checked for v0.2.0

- In the desktop app: printing, linking and opening outside files, `dict://`, copying to another project, opening a backup as a new project, a real web page in Materials, ⇧⌘V.
- Word and LibreOffice opening the exported files; LaTeX compiled; epubcheck on the new EPUB markup (CI runs it on push).
- Windows and Linux.

Changing the document in the editor goes through `openDocument()` only: with `setContent`, ⌘Z brought the previous scene's text into the next one (a bug of v0.1.2).

## In progress: GitHub Models as a research agent

Done (the i18n files also hold the Google work): agent `github` in `src/ai/research.ts` (`GITHUB_MODELS_URL`, `askCustom` with GitHub headers and `netFetch`), `src/data/sample.ts`, a hint box in Settings › AI agents, `settings.github.*` strings, 2 tests in `research.test.ts`. Default model `openai/gpt-4.1` (the one in GitHub's docs; `openai/gpt-5-mini` gave an unclassified error in the owner's first try).
In the browser the owner got a network error: `models.github.ai` sends no CORS headers, so it is **desktop-only** (`desktopOnlyAgents`, `DesktopOnlyError` → "works in the desktop app"; a red line in Settings on the web). To check in `pnpm desktop` with the owner's real token: that it answers and the default model exists. Existing writers see it off until they turn it on.

## Done: the site for search engines

`site/build.mjs`: absolute canonical, hreflang (with x-default) and Open Graph / Twitter tags on every page (`seo()`, base `NONPAPER_SITE`), `sitemap.xml`, `noindex` on `/app/`. After the push, the owner submits `https://nonpaper-app.github.io/nonpaper/sitemap.xml` in Google Search Console. Search Console ownership: the `google-site-verification` tag on the home pages (URL-prefix property).

## In progress: Google Drive and Google Docs

What it does, as the owner chose it:
1. **Import from Google Docs** — Manuscript "+" › "Import from Google Docs…": Google's picker, then the document (a Google Doc exported as Word, or a `.docx`/`.odt` as it is) goes through the existing import dialog.
2. **Open in Google Docs** — Export dialog, Word format: uploads the `.docx` to Drive converted to a Google Doc and opens it, to share and comment there.

Permission: `drive.file` only (non-sensitive, no Google verification needed). No server: the token stays in memory, about an hour.

### Files

| File | What |
|---|---|
| `src/connectors/google.ts` | sign-in (Google Identity Services token client), picker, Drive download/upload, desktop bridge client |
| `src/connectors/google.test.ts` | multipart body, bridge URL, bridge reply checks (3 tests) |
| `src/components/GoogleBridge.tsx` | the web page the desktop app opens in the browser (`?connect=google&action=pick\|token&port=&state=`) |
| `src/main.tsx` | renders `GoogleBridge` instead of `App` when `?connect=google` |
| `src-tauri/src/bridge.rs` | `bridge_listen`: one-shot listener on `127.0.0.1:<random port>`, emits `bridge-reply`, stops after the reply or 10 minutes |
| `src-tauri/capabilities/default.json` | opener may open `nonpaper-app.github.io`, `localhost:5199`, `docs.google.com` |
| `src/App.tsx`, `Binder.tsx`, `ExportDialog.tsx` | menu item, status line, "Open in Google Docs" button |
| `src/i18n/locales/{it,en}.json` | `import.google*`, `export.google*`, `connect.google.*` |
| `site/legal/{privacy,terms}.{it,en}.md`, `site/build.mjs`, `site/strings/*` | privacy and terms pages (`/privacy/`, `/terms/`, `/it/privacy/`, `/it/terms/`), linked in the footers; Google's consent screen links to them |
| `.github/workflows/pages.yml` | passes `secrets.GOOGLE_PICKER_KEY` as `VITE_GOOGLE_PICKER_KEY` to the web build |

Why the desktop app needs a bridge: Google signs in only from web origins registered on the OAuth client, and the Tauri window's origin cannot be one. So the app opens the website in the system browser; the page signs in, picks, and sends the browser to `http://127.0.0.1:<port>/done?state=…&token=…&id=…`; Rust passes the query to the page; `readBridgeReply` checks `state`.

### Checked so far

- `pnpm typecheck` passes; the 3 connector tests pass; `cargo check` passes; `node site/build.mjs` builds the four legal pages.
- In the browser (`pnpm dev`, localhost:5199): the menu item appears, clicking it opens Google's sign-in popup ("Apro Google Drive…" in the status bar). **The sign-in itself was not finished**: it needs the owner's click on Google's consent screen.

### Follow-up on 21 December 2026

- The Google desktop bridge now times out after ten minutes and removes its event listener if the browser reply never arrives. Use the registered `http://localhost:5199/` origin for the next OAuth check. The owner previously verified import on the web. Export and the desktop round trip still need a real account check.
- WordPress sharing now retries through `?rest_route=/wp/v2/posts` when `/wp-json/` returns 404 on a site using plain permalinks. The route was checked against a temporary local WordPress instance; Ghost 6 accepted a draft through the Admin API using the app's `v5.0` request header. Hosted WordPress and Ghost accounts remain unchecked.
- The desktop opener allowlist includes Medium and Substack. The site guide and home feature list mention both manual destinations.
- `pnpm typecheck` passes; `pnpm test` passes (353 tests); `node site/build.mjs` builds the bilingual site.

### Interface follow-up

- Ask the PDF sends relevant excerpts to the assigned Ollama model and links to the original pages. Answers without valid excerpt references are withheld. The scan dialog explains how to prepare a PDF with OCR before importing it. The unused OCR assignment and AI reconstruction label were removed.
- Manual sharing for Medium and Substack is available in Book › Publish without filling in a dummy profile. The Copy and Open buttons are separate.
- The selected store controls the full cover in the ZIP. IngramSpark needs the measured spine width before the package or standalone print cover can be saved.
- Storyboard suggestions made with built-in framing rules display their own badge. Older entries made by those rules are also left out of the displayed AI log and authorship statement.
- The PDF answer path was exercised with the installed `gemma4:12b` model on synthetic page text. It answered in Italian and cited page 3 after a blank first page. Typecheck and all 354 tests pass.

### To do, in order

1. **Web flow end to end** on localhost:5199: sign in, pick a Google Doc, see the import dialog with its chapters; then Export › Word › "Open in Google Docs" creates a doc and opens it. If Google answers `origin_mismatch` or `invalid_client`, new credentials can take minutes to hours to work.
2. **GitHub secret**: the owner runs it (agents were not allowed to): `cut -d= -f2- .env.local | tr -d '\n' | gh secret set GOOGLE_PICKER_KEY -R nonpaper-app/nonpaper` — never print the key.
3. **Desktop flow** (`pnpm tauri dev`): the bridge in dev points at `http://localhost:5199/`, so `pnpm dev` must run too. Things to watch:
   - Chrome's local network access rules: check that the https page may navigate to `http://127.0.0.1:<port>`; if Chrome blocks or asks, fall back to showing a code the writer pastes in the app.
   - The token arrives in the URL of a local request: it never leaves the computer, but it shows in the browser history for that tab. Acceptable for a one-hour, `drive.file` token; revisit if it matters.
   - The app window should come to the front after the reply (`set_focus`).
4. `pnpm test` (all), a guide paragraph (`site/guide/{it,en}.md`, section on importing and exporting), a section in `docs/features/import.md` and `docs/features/export.md`.
5. Commit (`git commit -s`, `Assisted-by: Claude Code`), the owner pushes. A desktop release (0.1.3) ships it in the app.

### Google Cloud setup (done, for reference)

- Project `nonpaper-517708`; Drive API and Picker API on; consent screen published ("In production"), scope `drive.file` only; support email is the group `nonpaper@googlegroups.com`.
- OAuth client (Web): the client ID is in `src/connectors/google.ts` (public by design). Authorized JavaScript origins: `https://nonpaper-app.github.io`, `http://localhost:5199`.
- Picker browser key: in `.env.local` as `VITE_GOOGLE_PICKER_KEY` (git-ignored), restricted to the Picker API and to the site and localhost referrers.
- Branding links: home `https://nonpaper-app.github.io/nonpaper/`, privacy `…/privacy/`, terms `…/terms/` (the pages above: they must be online before anyone outside sees the consent screen).

## Done, not committed: Scrivener parity, scripts, house style (15 December 2026)

Row by row in `docs/decisions/scrivener-parity.md`; how each part works in `docs/features/{interface,import,export,format,screenplay,spelling}.md`. `pnpm typecheck` clean, 272 tests pass, `cargo check` passes. Tried in the browser: house style (settings, check, accept all), composition, multiple selection and grouping, keep in sight, linked documents, back and forward, outline, search with a regular expression, stage, monologue and comic samples, PDF with a dedication and contents, saving, reopening, the first backup.

Nothing is committed: the same files also hold the Google connector and GitHub Models, not yet tried by the owner. Commit the lot once those are checked, or split them by hand.

Not checked by hand: DOCX in Word and ODT in LibreOffice (contents, styles, scripts); on the desktop, "Print…", opening a backup as a new project and a real web page into Materials; the radio sample; printing from the browser's own dialog.

Not now: iPad and iPhone apps (see the parity file). A free path later: the web app installed on the iPad (PWA).

## Later

- **Microsoft (Word online / OneDrive)**: same shape as Google (import + send for comments). Blocked: registering an app needs an Entra tenant, and a personal Microsoft account (even one made through GitHub) has none; getting one means an Azure free account, which asks for a credit card. The owner decided to do it later.
- No public API for consumer Microsoft Copilot; Microsoft 365 Copilot's Chat API (preview) needs Entra and a Copilot licence, the same block as the Microsoft connector.
- No RTF export (owner's decision). Pages files cannot be read: users export to Word first.
- Still unverified by hand: the Windows installer, double-clicking a `.non` in the Finder, the website's download area on each system.
