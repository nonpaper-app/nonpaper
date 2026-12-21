# Import

Bringing manuscripts and research in. Code: `src/import/`, PDF reading in `src/components/`.

## Import

Principle: import loses nothing. Whatever we cannot convert ends up in a «Da sistemare» ("To sort out") note with the original attached, and the binder preview is always shown before confirming.

- **v1:** Scrivener (`.scriv`), Word/Google Docs (`.docx`, done December 2026 with our own reader in `src/import/docx.ts`), Markdown and plain text (folders too: Obsidian, Ulysses, iA Writer), Fountain, Final Draft (`.fdx`), **PDF** (done in the prototype, see below).
- **v1.x:** ODT (done December 2026, `src/import/odt.ts`), RTF, EPUB, Plottr / Aeon Timeline / Campfire (characters and places), saved web pages with their source.

## PDF

Everything runs locally with pdf.js (Apache-2.0); no file leaves the computer.

- **PDF as research** (done): reading with selectable text, zoom, text search (ignores case and accents), **yellow highlighter** — every highlight becomes a Research note with the quotation and page, placed right below the PDF.
- **PDF as manuscript** (done, button next to «Manoscritto» / "Manuscript"): (rewritten 15 December 2026, `src/pdf/manuscript.ts`, tests in `manuscript.test.ts`) rebuilds lines, columns and paragraphs, with margins measured page by page (bound books mirror them); removes running heads, also those that change with the chapter, and page numbers; rejoins hyphenated words; keeps italics and bold; puts footnotes and chapter endnotes back at their numbers; gives drop caps back to their word. Known limit: where paragraphs have no indent and no space between them, one whose last line is full joins the next. Recognizes chapters (keywords, Roman numerals, font size) and scene breaks (`* * *`, `⁂`). Headings recognized only by font size are flagged for checking. Imported words do not count toward the daily target.

The PDF import preview accepts short manuscripts with selectable text. It shows the scan notice when no manuscript text remains after filtering, or when a file of three pages or more has under 20 letters a page. For scans, run OCR separately and import the PDF with selectable text. The importer reconstructs layouts using the positions and formatting of the PDF text.

## Scrivener (15 December 2026)

"Import a Scrivener project" in the project menu. On the Mac the `.scriv` package is chosen like a file (or a zip of it); elsewhere a folder; on the web a folder where the browser allows it, otherwise a zip. Comes over: the binder (Draft as the manuscript, Research as Materials, character and place sheets), texts from RTF with bold, italics, lists, tables, pictures, footnotes, comments and annotations, synopses, notes, labels, statuses, keywords, snapshots and "include in compile". A report says what did not come over (collections, compile settings, section types, web archives, audio and video and so on). The Scrivener project is only read, never changed. Code: `src/import/{rtf,scrivener,scrivenerFolder}.ts`; tested on Scrivener's own `Tutorial.scriv`.

## Texts, outlines and scripts into Materials (15 December 2026)

"Import texts and outlines" in the "+" of Materials, or files dropped there. RTF, plain text, Markdown and HTML become notes; OPML a tree of folders and notes (`_note` becomes the note's text, a folder's becomes its synopsis, an address becomes a link); Final Draft (`.fdx`) and Fountain become scenes at the end of the manuscript in a script project, cut at each scene heading, and one readable note in any other project. A file that is not what its name says is reported and skipped. Pictures linked from HTML files on a server are left out: opening a note never calls the web. Code: `src/import/materials.ts`, `src/import/sanitize.ts` (the list of tags that get through), tests in `materials.test.ts`.

## Web pages (15 December 2026)

"Add a web page" in the same menu, or a link dropped on Materials: a note with the page's title, address and the day it was saved. The desktop app also reads the page (https only, up to 5 MB, 15 seconds) and keeps its main text, cleaned like any imported HTML; it uses the HTTP permission that was already there (`https://*`, for the writer's own AI server and blogs). A browser may not read other sites, so there only the link stays. Text loaded by scripts is not read. Code: `src/import/webPage.ts`, `src/components/WebPageDialog.tsx`.
