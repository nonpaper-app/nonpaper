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
