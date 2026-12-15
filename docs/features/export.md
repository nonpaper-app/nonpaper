# Export

Code: `src/export/`.

## Layouts and formats

Export (project menu or ⌘E) builds the real file in the browser and previews it before saving. Nothing is sent anywhere. Libraries: pdf-lib with fontkit, docx, fflate (all MIT); fonts embedded in PDFs are Courier Prime and Literata (OFL).

**The writer chooses the layout**, and the engines follow it exactly: they never stretch lines, squeeze margins or change the paper to make text fit. The layout is saved in the project (`project.json` → `settings.printLayout` / `settings.epubLayout`), see `src/export/layout.ts`.

- Print (PDF and DOCX share it): page size (A4, Letter, A5, B format, 14 × 21, 13 × 20, pocket 12 × 19, 6 × 9 in, or any size), margins and mirrored margins for facing pages, typeface (Literata, EB Garamond, iA Writer Quattro, Courier Prime, embedded in the PDF), size and leading, a fixed grid of characters × lines for monospace, left or justified, hyphenation (TeX patterns for Italian and English, `hyphen`, ISC), first-line indent or block paragraphs, no indent after headings and breaks, widows and orphans, chapters on a new page / right-hand page / run on, title drop, size, alignment and capitals, scene break mark, running heads (manuscript "Surname / TITLE / n" or book: author on the left, title on the right, none on chapter openings), page numbers (top right, top outside, bottom centre, bottom outside), title page, closing word.
- Starting points (presets): Cartella editoriale (A4, 30 × 60, Courier 12), Standard Manuscript Format (Shunn), Book 14 × 21, Pocket 12 × 19, A5, Reading copy. Changing anything makes the layout "custom".
- Ebook: typeface (the reader's own, or one of the four, embedded as WOFF), line height, left or justified, hyphenation, indented or spaced paragraphs, no indent after headings, drop cap, chapter title alignment, size and capitals, scene break mark. Text size always stays with the reader.

| Format | What it follows |
|---|---|
| Novel PDF / DOCX | the print layout above; in DOCX every line has an exact height, chapters on right-hand pages are odd-page sections, mirrored margins are set in Word's settings |
| Novel EPUB | EPUB 3.3 + EPUB Accessibility 1.1 metadata, and the ebook layout; one section per chapter (parts as `doc-part`), real headings, `<hr>` scene breaks, nav with toc and landmarks, NCX for old readers |
| Novel Markdown | chapters as headings, `* * *` breaks |
| Screenplay PDF | Industry format: Courier 12, 6 lines an inch, 1.5″ left margin, cues 3.7″, dialogue 2.5″ × 3.5″, parentheticals 3.1″; headings keep two lines with them, cues keep two lines of dialogue, speeches split with (MORE) / NAME (CONT'D); page numbers "2." from page 2; optional scene numbers; A4 or Letter |
| Screenplay FDX | Final Draft 8+ XML: element types, italics/bold, title page |
| Screenplay Fountain | Fountain 1.1 with title page keys `Title`, `Credit`, `Author` |
| Storyboard PDF | landscape, 3 × 2 shots, framing, move, seconds, description; sketches as vectors, photos cropped to the frame |

Checked in the prototype: 30 lines and at most 60 characters on every page of a 34-page cartella (and 8,640 × 14,400 twips of text area in DOCX); 27 lines × 65 characters in Shunn; the 14 × 21 book opens chapters on right-hand pages after a blank back of the title page, with running heads and outside folios on facing pages.

EPUB validated in CI (`.github/workflows/epubcheck.yml`, December 2026): `src/export/epubcheck.test.ts` builds three EPUBs from the sample project:
- one with the reader's font;
- one with a cover, the Literata font embedded and a drop cap;
- an essay with footnotes and bibliography in Garamond.

W3C epubcheck 5.4.0 then checks them, and any error or warning fails the run.

Still to do: PDF/A for archives, the screenplay in DOCX, the desktop save dialog instead of a download.

## Everything the editor holds, in every format (14 December 2026)

`parseHtml` (`src/export/source.ts`) reads a scene into paragraphs with a `style` (h2, h3, quote, bullet, ordered, break), `align`, list `num`/`depth`/`cont`, a `picture` or a `table`, and runs with italic, bold, underline, strike, highlight and `href`.
- **EPUB**: real `<h*>`, `<blockquote>`, nested `<ul>`/`<ol>`, `<figure>` with the picture in `images/`, `<table>` with `<thead>`, `<u>`, `<s>`, `<mark>`, links. The rich fixture in `epubcheck.test.ts` passes epubcheck with no messages.
- **DOCX**: Word's heading styles (in the book's type, not Word's blue), numbering for lists, indented quotations, pictures fitted to the text width, tables with fixed widths and a repeated header row, underline, strikethrough, yellow highlight, hyperlinks.
- **PDF**: everything stays on the line grid of the layout: headings keep two lines with them, quotations are inset on both sides, list markers hang, a picture takes whole lines (at most 60% of the page, never above 150 dpi), table rows never split across pages, marks are drawn as lines and a yellow band. PNG and JPEG pictures; other types print their description. The PDF engine loads fonts from Vite, so it was checked in the browser (pages rendered with pdftoppm), not in vitest.

## Pages around the book, contents, styles, replacements (15 December 2026)

Every prose format goes through `compile` (`src/export/compile.ts`), which applies the replacements, works out the writer's styles and says where parts and chapters start (`openings`).

- **Front and back matter**: a scene with `matter` (copyright, dedication, epigraph, preface, acknowledgements, about) is lifted out of wherever it sits (`chaptersOf`) and goes before or after the text, in that order; a folder that holds only such pages is not a chapter. Preface, acknowledgements and about show their title and are in the contents; the others show only their text. The bibliography comes before the acknowledgements. PDF, DOCX and ODT: one page each, no running head or number on the untitled ones; copyright at the foot, on the back of the title page in a bound book; dedication and epigraph centred, a third of the way down. A manuscript numbers its pages from the preface or the first chapter. EPUB: `epub:type` and DPUB-ARIA roles, landmarks point to the first chapter.
- **Contents** (`toc`): the PDF has real page numbers and dot leaders. DOCX has Word's own field, filled with the titles; Word asks to update it on opening and then writes the numbers (programs that do not update fields show titles without numbers). ODT has an index filled with the page numbers of the same layout set as a PDF, close but not certain until the index is updated. Chapter titles are real headings (Heading 1...), and headings inside the text come below the deepest of them, so the contents list only chapters.
- **Parts** (`partPage`: own page, or on their first chapter's) and **scene titles** (`sceneTitles`, in place of the break mark; also for EPUB and HTML). Unset options behave as before, so saved layouts open unchanged.
- **Styles of the text** (`textStyles`): fonts, sizes, colours and spacing from the editor, or the layout alone. Unset means yes, except in a Courier manuscript. With the layout alone, a style keeps its italics, bold, capitals, alignment and inset. Built-in styles still as a new project has them leave the choice to the layout. DOCX and ODT get real named styles; EPUB and HTML classes, with sizes relative to the body (which stays the reader's) and the app's typefaces embedded in the EPUB; the PDF keeps its line grid, rounding spacing to whole lines. A PDF holds only the app's four typefaces: the export dialog names the computer's fonts it replaces.
- **Replacements** (`printLayout.replacements`, one list for every prose format, kept when the preset changes): exact text, case-sensitive, also across bold or italic boundaries, in notes and tables; not in titles.

Checked with `src/export/compile.test.ts` (set `COMPILE_OUT` to a folder to keep the files): PDFs rendered with pdftoppm, EPUBs through epubcheck with no messages, ODT against the ODF 1.3 schema. The DOCX has not been opened in Word, nor the ODT in LibreOffice.

## Printing (15 December 2026)

"Print…" in the export dialog, for the PDF: in the browser its print dialog opens on the preview; the desktop webview cannot print a PDF, so the file opens in the computer's PDF program (`open_pdf` in `src-tauri/src/handoff.rs`, `printPdf` in `src/publish/handoff.ts`).

## Section types, placeholders, items and LaTeX (15 December 2026)

- **Section types** (`src/project/sections.ts`): every item is a part, a chapter, a scene or a type of the writer's own. It is guessed from the binder (a folder that holds only folders is a part, any other folder a chapter, a text a scene) unless `BinderNode.sectionType` says otherwise. The types and their look live in `printLayout.sections`: what a type is set as, title shown or not, new page or not, the mark before it. A choice left unset follows the layout. Like the replacements, the list serves every prose format and stays when the preset changes. `chaptersOf` uses the types to decide where chapters start (a text set as a chapter takes the texts after it; a folder set as a scene stays in its chapter); `placed` in `compile.ts` writes the result on each chapter and scene, and the formats read only that. In EPUB and HTML a new page inside a chapter is `<hr class="newpage">`; Markdown and plain text have no pages, so there it is the usual mark. An item whose type was removed goes back to the guessed one.
- **Text of a folder** (`docs[folder.id]`): set after the folder's title and before what it holds, in every prose format.
- **Placeholders** (`src/export/placeholders.ts`): `<$title>`, `<$author>`, `<$wordcount>` (`:1000` rounds), `<$charcount>`, `<$date>`, `<$year>`, `<$chapter>`, `<$part>` (`:roman`), `<$chaptertitle>`, `<$parttitle>`, in the text, notes, tables and titles, also when bold or italic starts halfway. Worked out only on export, before the replacements; an unknown one stays as typed. Chapters count even when their title is hidden. Scripts and single items leave them as typed.
- **LaTeX** (`latex.ts`): class `book` with the layout's paper, margins and chapter openings; type is LaTeX's. Titles have no numbers but are in the contents; real footnotes, lists, tables. With pictures the download is a zip. Text colours and fonts of the writer's styles are left out.
- **MultiMarkdown**: `toMarkdown` with a metadata header and `[^1]` notes.
- **Item by item** (`items.ts`), also for scripts: a zip with one file for each text (Markdown, text or Word; Fountain for scripts) in numbered folders; OPML with synopses in `_note`; CSV with one row an item, UTF-8 with BOM, `;` where the decimal mark is a comma, and no cell that a spreadsheet would run as a formula. These list the whole manuscript, also what is left out of the book.
- **The board on paper** (`boardPdf.ts`, `components/PrintBoard.tsx`): cards, eight a page with lines to cut along, and the outline as a landscape table with the columns switched on. A4 in Italian, Letter otherwise.

Checked with `src/export/sections.test.ts`. No LaTeX engine was at hand: the `.tex` file was checked only for escaping, balanced braces and environments.
