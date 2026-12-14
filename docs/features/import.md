# Import

Bringing manuscripts and research in. Code: `src/import/`, PDF reading in `src/components/`.

## Import

Principle: import loses nothing. Whatever we cannot convert ends up in a «Da sistemare» ("To sort out") note with the original attached, and the binder preview is always shown before confirming.

- **v1:** Scrivener (`.scriv`), Word/Google Docs (`.docx`, done December 2026 with our own reader in `src/import/docx.ts`), Markdown and plain text (folders too: Obsidian, Ulysses, iA Writer), Fountain, Final Draft (`.fdx`), **PDF** (done in the prototype, see below).
- **v1.x:** ODT (done December 2026, `src/import/odt.ts`), RTF, EPUB, Plottr / Aeon Timeline / Campfire (characters and places), saved web pages with their source.

## PDF

Everything runs locally with pdf.js (Apache-2.0); no file leaves the computer.

- **PDF as research** (done): reading with selectable text, zoom, text search (ignores case and accents), **yellow highlighter** — every highlight becomes a Research note with the quotation and page, placed right below the PDF.
- **PDF as manuscript** (done, button next to «Manoscritto» / "Manuscript"): rebuilds lines and paragraphs, removes repeated running heads and page numbers, rejoins hyphenated words, recognizes chapters (keywords, Roman numerals, font size) and scene breaks (`* * *`, `⁂`). Headings recognized only by font size are flagged for checking. Imported words do not count toward the daily target.
