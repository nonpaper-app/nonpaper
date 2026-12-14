# Essays: notes and citations

Code: `src/editor/notes.ts`, `src/integrations/zotero.ts`.

## Notes and citations

- **Essay** is a third project type in New project. It is prose with notes and a bibliography; notes also work in a novel, since types can be mixed.
- **Footnotes** (`src/editor/notes.ts`): ⌘⌥F (Ctrl+Alt+F) or the button at the foot of the sheet puts a note at the cursor. Its number is its place in the scene, and its text is written at the foot of the sheet, as on a printed page. Clicking a number goes to its note; Enter or Escape goes back to the text. Notes are plain text.
- **Citations** from Zotero (Research › Zotero › Cite), in the CSL style chosen in Settings: a footnote with the citation in note styles (Chicago notes), "(Rossi 2020, 12)" in the text in author–date styles (APA, MLA). Either way the work joins `references` in `project.json` (title, citation, bibliography entry, by Zotero key), and only cited works make the bibliography.
- **Saved** as Pandoc inline notes, `^[text]`, so the Markdown stays readable and converts with Pandoc; a note that cites a work keeps its key as a small `<sup data-note data-cite>` tag, and an in-text citation as `<span data-cite>`.
- **Export**: DOCX has Word's own footnotes and closes with the bibliography (hanging indent). PDF and EPUB put the notes at the end of each chapter, numbered from 1 in each chapter, then the bibliography; in the EPUB each number links to its note and back (`doc-noteref`, `doc-backlink`). Markdown keeps `^[text]` and ends with the bibliography.
- Later: footnotes at the bottom of each PDF page, and italics inside notes.
