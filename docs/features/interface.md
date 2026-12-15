# Interface

Modes, appearances, the web prototype and how to start it. Code: `src/components/`, `src/App.tsx`.

## Modes and appearances
- Vite + React 19 + TypeScript + Tailwind v4 + TipTap 3 + i18next + Excalidraw. Start with `pnpm dev` at http://localhost:5199.
- Two modes: **Writing** (door closed: no AI, no red marks) and **Revision** (door open: Research, Advisor, Proofs).
- **Four appearances** to choose from ("Appearance" menu at the top, remembered between sessions): **Minimal** (default: white, iA Writer Quattro), **Editorial** (ivory and Garamond, like an Adelphi book), **Desk** (oak desktop, manila folders, typewritten sheet in Courier Prime), **Night** (dark, Literata). All colors are CSS variables: a new theme is just a block of variables.
- **Night on a timer** (on by default, 21:00 → 07:00, both editable): in the evening the app turns to Night on its own and in the morning goes back to the chosen theme, with a slow fade instead of a flash. Checked every half minute and when the window comes back, so it also follows a Mac waking from sleep.
- The sample project is in-memory; the AI roles are real (see [ai.md](ai.md)).

## The editor (14 December 2026)

A full editor for prose (`src/components/FormatBar.tsx`, TipTap extensions in `App.tsx`). The bar above the page: paragraph style (text, heading, subheading, quotation, bulleted and numbered list), bold, italics, underline, strikethrough, highlight, alignment, lists, link, picture, table (with a menu to add and remove rows and columns when the cursor is in one), scene break (⁂), undo and redo. Pictures can also be pasted or dragged into the text. Typing turns quotes into « » in Italian and “ ” in English, apostrophes into ’, `--` into a dash and `...` into an ellipsis (the language is read when the editor starts).

Change case (upper, lower, initials) is with strikethrough (`src/editor/changeCase.ts`). The book font is used only on the page (text, title, synopsis, notes); every panel and dialog uses the interface font.

## The binder (15 December 2026)

The "…" at the end of each row: rename, move up or down, duplicate, split the open scene at the cursor, merge a scene with the next one, leave out of the book (or put back), status, label (or a new one, with the next colour of a fixed set), move to the trash. Rows can be dragged before or after another row, or into a folder, within one section. The trash appears at the bottom of the binder only when it holds something: "Put back" returns an item to the folder it came from (or the end of its section), "Delete for good" removes it, "Empty" clears it with an undo. Items left out of the book are faded, with a crossed-book mark; labels show as a coloured square in the binder and a coloured bar on the board's cards. Code: `src/components/Binder.tsx`, the helpers in `src/data/tree.ts`, the actions in `App.tsx` (`trashNode`, `restoreNode`, `duplicateNode`, `splitScene`, `mergeNext`).

Several items at once: ⌘-click or ⇧-click, then the row menu acts on all of them (group into a new folder, status, label, bookmark, trash). Above the list: a filter by title, and Back and Forward through the documents opened. ⌥⌘↑ and ⌥⌘↓ open the document before or after. Bookmarked items have their own section at the top.

## Card, lists, outline, targets (15 December 2026)

- **Card** (first tab of the panel, `Inspector.tsx`): synopsis, status, label, keywords, word target, in the book or not, what page it is (front and back matter), linked documents (`BinderNode.related`), bookmark.
- **Statuses, labels, keywords** are the project's own (`src/project/lists.tsx`, Settings › Statuses and labels). A removed status shows as none; nothing else is lost.
- **Board** has three views: cards, outline with columns to choose, edited in place (`Outliner.tsx`), and the texts one after the other, to read.
- **Targets** (the goal in the footer, `GoalsDialog.tsx`, `src/project/goals.ts`): day, project, deadline with the words a day it takes, and the history of the days written, kept in the project.
- **Keep in sight** (`QuickReference.tsx`): a document in a small panel, to read while writing another. Read-only.
- **Only the page** (⌥⌘↩, `Composition.tsx`): full screen, the current paragraph in full ink and kept at the centre, no marks; Esc leaves. ⌥⌘F stays the footnote, as in Word.

## Two pages, tabs, layouts, folder texts (15 December 2026)

- **Open beside** (row menu, `SecondPane.tsx`): a second document next to the first, both written. It takes the main editor's extensions, has its own undo, and shows a PDF, picture or video when the item is one. The same document is never open twice: choosing it on the main page swaps the two. Comments, proofs and dictation work on the main page.
- **Undo belongs to a document**: `openDocument()` (`src/editor/openDocument.ts`) starts a fresh editor state. Never change document with `setContent` alone: ⌘Z would bring the previous scene's text into the new one.
- **Keep as a tab** (row menu): documents above the page. **Window layouts** (header, `LayoutsMenu.tsx`): columns, panel, board view and second page saved under a name on this computer.
- **A folder's own text**: from the board's header or the row menu; it opens the book's chapter, before the scenes. `folderPage` in `App.tsx` says whether the page or the board is showing. Not in script projects.
- **Binder**: icons (`nodeIcons.ts`, set in the Card), filter by status, label and keyword, sort once by title, story date, status or label, ungroup a folder.
- **Board**: a free table (`BinderNode.pos`, changes nothing in the book) and columns by label.
- **Your own fields** (`settings.fields`, Settings › Statuses and labels): text, date or yes/no, in the Card and as outline columns.
- **Title and synopsis from the text** (Card, `src/text/fromText.ts`): the first words the writer wrote, no AI.

## Comments and annotations (15 December 2026)

Select words and press ⌘⇧M (or the button in the bar): the comment opens in the Comments tab beside the page, with a colour and its quotation; clicking the quotation selects it in the text. ⌘⇧A turns the selection into an annotation, coloured text inside the page. Neither goes into any export nor into the word count. Code: `src/editor/comments.ts`, `src/components/CommentsPanel.tsx`.

## Small screens

`src/narrow.ts` has the two widths. Below 1180 px the side panel starts closed and opens over the page; below 820 px the binder does too, one at a time, picking an item closes it, and the top bar takes two lines (project and panels, then views and mode). Full screen and window layouts are left out there. Two documents stack one above the other. Opening a project folder still needs a browser that can (`canUseFolders`); elsewhere only the sample opens.
