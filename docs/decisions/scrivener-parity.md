# Scrivener parity

What Scrivener 3 (macOS 3.5.2, manual revision 3.4.1, October 2025) does and Nonpaper did not, checked on 14 December 2026 against the manual's Appendix A (every menu command) and chapters 5–26, and against Nonpaper's code. The owner's decision: all of it, apart from the iOS app (no budget). Mark a row done here when it ships, with the commit.

Importance: **B** blocker for a writer switching from Scrivener, **W** expected in the first week, **N** nice to have. "§" is the section of Scrivener's manual (`/Applications/Scrivener.app/Contents/Resources/Scrivener User Manual.pdf`). A real project to test import with: `/Applications/Scrivener.app/Contents/Resources/Tutorial.scriv`.

## Order of work

1. Import `.scriv` (B).
2. Formatting: done 14 December 2026 (bar, lists, tables, pictures, links, highlight, alignment, smart quotes, all in every export).
3. Comments and inline annotations (B).
4. Compile control: include/exclude per item, front and back matter written by the author, separators, printed table of contents (B).
5. Scrivenings and split editor.
6. Labels, keywords, custom metadata, editable statuses; colours on cards and outline.
7. Outliner; drag and drop in the binder; multiple selection.
8. Targets (project, session, deadline), statistics, writing history.
9. Trash, duplicate, split and merge documents, folders with text, automatic backups.
10. Document links, bookmarks, Quick Reference; composition, typewriter scrolling, focus mode.
11. The rest of the table, by importance.

## Gaps

### Project and binder
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Import `.scriv` | done 15 Dec 2026 (folder or zip; Tutorial.scriv imports whole; report of what did not come over) | 9.1 | B |
| Trash (deleting can be undone) | done 15 Dec 2026: a Trash section, put back into the same folder, delete for good, empty | 6.2 | W |
| Drag items in the binder, also between folders | done 15 Dec 2026 (before, after, inside a folder; same section) | 6.3 | W |
| Duplicate; split at the cursor; merge | done 15 Dec 2026 (merge with the next scene) | 15.4 | W |
| Folders that hold text too | done 15 Dec 2026 | 7.3 | W |
| Multiple selection and actions on all of it | done 15 Dec 2026 (group, status, label, bookmark, trash; dragging) | 6.4 | W |
| "Include in compile" per item | done 15 Dec 2026 (binder menu, every export) | 12.4 | W |
| Automatic backups (on close, zipped) | done 15 Dec 2026 (zip, 15 seconds after opening and every 4 hours if changed, 10 kept) | 5.2 | W |
| Group / ungroup into a folder | done 15 Dec 2026 | A.9 | N |
| Section types with default layouts | done 15 Dec 2026 | 7.6 | N |
| Custom binder icons | done 15 Dec 2026 (a set of 38; pictures of the writer's own missing) | 7.4 | N |
| Project templates, save as template | done 15 Dec 2026 | 5.4 | N |
| Copy items to another project | done 15 Dec 2026 | A.9 | N |

### Editor and writing
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Formatting bar | done 14 Dec 2026: style, bold, italics, underline, strikethrough, highlight, alignment, lists, undo; no text colour by choice | 15.7 | B |
| Pictures inside the text | done 14 Dec 2026, in every export | 15.6 | W |
| Links in the text | done 14 Dec 2026 | 15.3 | W |
| Tables | done 14 Dec 2026, in every export | A.10 | W |
| Smart quotes and dashes | done 15 Dec 2026 (with change case) | A.4 | W |
| Page view (the text as pages) | done 15 Dec 2026 (an approximation of the printed pages) | 16.2 | N |
| Ruler, tabs, indents | done 15 Dec 2026 | A.10 | N |
| Paste and match style, copy formatting | done 15 Dec 2026 | A.10 | N |
| Auto-completion, text tidying | done 15 Dec 2026 | 20.2 | N |
| Breaks, date and time, special characters | done 15 Dec 2026 | A.5 | N |

### Organising
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Corkboard: free positions, label colours, groups | done 15 Dec 2026: cards, free table, columns by label, sticky, voice and video notes | 8.2 | W |
| Labels with colours on cards and outline | done 15 Dec 2026 (binder, board, outline) | A.6 | W |
| Editable statuses | done 15 Dec 2026 | 13.5 | W |
| Outliner with columns | done 15 Dec 2026 | 8.3 | W |
| Sort items; filter by metadata | done 15 Dec 2026 | 11.4 | N |
| Title and synopsis from the text | done 15 Dec 2026 | A.9 | N |

### Research
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Web pages into Materials | done 15 Dec 2026 (the desktop app also keeps the text) | 9.1 | W |
| Quick Reference (a document in its own floating panel) | done 15 Dec 2026, beside a second page to write in | 12.6 | W |
| Bookmarks, per project and per document | done 15 Dec 2026 (bookmarks in the binder; linked documents in the Card) | 10.3 | W |
| Import RTF, FDX, OPML, plain text as material | done 15 Dec 2026 (RTF, TXT, Markdown, HTML, OPML, FDX, Fountain) | 9.1 | W |
| Links to outside files without copying | done 15 Dec 2026 (not yet tried on the desktop) | 9.2 | N |
| Audio and video | done 15 Dec 2026: video files and YouTube/Vimeo/Drive links in Materials and on the board; voice notes on the board | A.7 | W |

### Search and navigation
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Search with a scope (titles, text, synopsis, notes, metadata), regex | done 15 Dec 2026 | 11.1 | W |
| Filter the binder by title | done 15 Dec 2026 | 11.5 | W |
| Inspector: synopsis, notes, metadata, versions, comments in one panel | done 15 Dec 2026 (Card tab, beside Notebook, Comments, Versions) | ch. 13 | W |
| Back / forward, history, layouts, tabs | done 15 Dec 2026 (back, forward, tabs, saved layouts) | 12.3 | N |
| Go to next document, reveal in binder | done 15 Dec 2026 (⌥⌘↑ ⌥⌘↓) | A.7 | N |
| Find by formatting | done 15 Dec 2026 | 11.6 | N |

### Styles, annotations, footnotes
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Comments in the margin | done 15 Dec 2026: a Comments tab beside the page, ⌘⇧M, colours; not in the book | 18.3 | B |
| Inline annotations (not compiled) | done 15 Dec 2026: ⌘⇧A, not in the book nor in the word count | 18.2 | B |
| Paragraph and character styles | done 15 Dec 2026, also in exports | ch. 17 | W |
| Highlights | done 14 Dec 2026 (text colour left out: the layout sets the type) | 18.5 | W |
| Revision colours for prose | done 15 Dec 2026 | 18.6 | N |
| Editor font and line spacing per writer | done 15 Dec 2026 | B.1.1 | N |

### Writing tools
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Project and session targets, deadline, statistics, history | done 15 Dec 2026 | 20.1 | W |
| Composition mode, typewriter scrolling, focus on the current paragraph | done 15 Dec 2026 (⌥⌘↩) | ch. 16 | W |
| Name generator, thesaurus, word frequency | done 15 Dec 2026 | 20.4 | N |
| Dictionary lookup | done 15 Dec 2026 | A.4 | N |
| Session timer | done 15 Dec 2026 | 20.1 | N |

### Compile, export, printing
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Choose what compiles | done 15 Dec 2026 (per item, folders with all they hold) | 23.4 | B |
| Front and back matter written by the author (dedication, copyright, acknowledgements) | done 15 Dec 2026 | 23.4 | B |
| Section layouts and separators per type | done 15 Dec 2026 (scene separators and titles, part pages, replacements); no layout per section type | ch. 24 | B |
| Printed table of contents (PDF, DOCX) | done 15 Dec 2026 (PDF, DOCX, ODT) | ch. 22 | W |
| Replacements at compile (quotes, dashes, case) | done 15 Dec 2026 | 24.13 | W |
| ODT, HTML, plain text | done 15 Dec 2026 (ODT validated against the ODF 1.3 schema) | 23.5 | W |
| Print (document, cards, outline) | done 15 Dec 2026 for manuscript, cards and outline | ch. 26 | W |
| Placeholders (`<$title>`, word count…) | done 15 Dec 2026 | 23.4 | N |
| LaTeX, MultiMarkdown, OPML | done 15 Dec 2026 (LaTeX not yet compiled by us) | ch. 21 | N |
| Export items as files; metadata to a spreadsheet | done 15 Dec 2026 | ch. 25 | N |

### Scriptwriting, settings
| Feature | Nonpaper today | § | Imp. |
|---|---|---|---|
| Custom script formats (stage, radio, comics) | done 15 Dec 2026: film, stage, dramatic and comic monologue, radio, comics; no format editor | 19.7 | W |
| Project settings: labels, statuses, keywords, icons | done 15 Dec 2026 (no custom icons) | App. C | W |
| Custom toolbar and shortcuts | done 15 Dec 2026 | A.1 | N |

## Still open after 15 December 2026

Of the rows marked W: folders with their own text, two editors side by side (Keep in sight is read-only), printing the cards and the outline. The rest is N.

## Queued by the owner

- iPhone and iPad (15 Dec 2026): Tauri 2 mobile build, the `.ipa` on GitHub Releases next to the desktop installers, installed with AltStore or SideStore (no App Store, no budget). To check before starting: sideloading with a free Apple ID expires every 7 days and allows 3 apps; AltStore PAL (EU) needs apps notarized by Apple, so a paid developer account; folders in iCloud Drive through the document picker with security-scoped bookmarks, without iCloud entitlements.

Left out as power-user features: AppleScript and Services, Touch Bar, MathType, Print to Scrivener, scratchpad, Spotlight, Compile Format Designer internals (CSS, LaTeX, Pandoc options), tabbed windows.

## What Nonpaper has and Scrivener does not

Timeline (story and chronology, "What if…?" branches), places on real and historical maps, offline map, concept maps, drawings, the scene strip (moon, sun, historical weather, ages), storyboard and animatic, locked pages and A-scenes, the researcher with several agents, the proofreader and the advisor, continuity, anachronisms, repetitions, characters from the text, AI log and authorship certificate, covers and print spreads with PDF/X and ISBN barcode, store packages, blogs and social, Kindle and Calibre, Zotero citations in CSL styles, submissions tracker, the drawer, galley proof, local dictation, web and Linux, sync with conflicts kept as versions.
