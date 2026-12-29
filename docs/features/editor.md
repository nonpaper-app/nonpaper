# Writing tools in the editor

The bar, lists, tables and the rest of the formatting are in `interface.md`. This file is what came on 15 December 2026 to close the editor rows of the Scrivener table.

All the tools that live inside the editor come in one extension, `EditorTools` (`src/editor/tools.ts`): any editor of the window gets them with the same options (language, words to complete, shape of the page, revision colours). `toolsOf(editor)` gives the options back to menus. What a writer chooses about the page is kept on the computer (`src/editor/prefs.ts`, `localStorage` key `nonpaper-editor`), never in the project.

## Commands and shortcuts

`src/commands.ts` is the list of every command with a shortcut, its default keys and, for commands on the text, what it does. One listener on the window reads the keys before the editor does (`useShortcutKeys` in `App.tsx`), so a shortcut the writer changed wins, and a default that was moved stops working in the editor too. Commands on the text run in the editor that has the cursor; commands of the app are provided by whoever does them, with `useCommands({ id: run })`.

Settings › Shortcuts (`ShortcutsSection.tsx`): click the keys, press the new ones; clashes are shown under both commands, keys of the system are refused, each command or all of them go back. Only differences from the defaults are saved (`nonpaper-shortcuts`). To add a command: a line in `commands`, its name in `commands.*` of both languages (a test checks), and show its keys with `useKeyHint()`, never by hand.

## The page

- **Font, size, spacing** of the writer, over any of the four appearances: Settings › Editor and bar (`EditorSection.tsx`). They set `--font-book`, `--book-size` and `--book-leading`; exports do not change.
- **Bar**: each group can be put away in the same page; its shortcuts go on working.
- **Text as pages** (`pageView.ts`): the text is measured and cut between two lines where a page with the proportions of the print layout (or A4) would end. It is an approximation: the type, hyphenation and notes on the screen are not the printed ones, so the PDF may break a few lines before or after. The gaps are decorations: nothing is written in the document. Tables are never cut.
- **Paragraphs on the page** (29 December 2026): as in a word processor, Enter starts a paragraph with 0.6em of space and no indent (`src/styles.css`). The writer chooses in the format bar, under Line and paragraph spacing: "with space between them" or "with an indent, as in books", which sets the Body text style of the project (indent 1.5em, space after 0); the first paragraph of a scene stays flush. Exports keep their own layout setting.
- **Size menu**: the field takes the focus and its number is selected, so typing a size and Enter applies it (`Menu.tsx` leaves the focus in a field that took it). "Use N for all the text" sets the size of the Body text style, as Word's "Set as default": a size given to selected words does not reach empty lines, new scenes or a line started after an empty one.
- **Ruler** (`Ruler.tsx`): first-line, left and right indents and tab stops of the selected paragraphs, in centimetres, by dragging or with the arrow keys. Click for a stop, drag it away or press Delete to remove it, double-click or Enter to change its kind (left, centre, right).

## What the text can hold

| What | In the HTML and in the `.non` Markdown |
|---|---|
| Indents | `margin-left`, `margin-right`, `text-indent` in cm, in the paragraph's `style` |
| Tab stops | `data-tabs="2 5.5c 12r"` on the paragraph: centimetres from the edge of the text, `c` centred, `r` right |
| A tab | `<span data-tab="">` with a tab inside (`&#9;` in Markdown, where spaces are gathered). Without a stop after it, every 1.25 cm |
| Page break | `break-before: page` in the `style` of the paragraph that starts the page |
| Revision colour | `<span data-rev="blue">`, taken out of the book by `forBook` |

Tab types a tab in running text only: in lists and tables it keeps its job, and Shift+Tab still leaves the page with the keyboard.

## Tools menu

- **Copy and paste formatting** (⌥⌘C, ⌥⌘V): words inside a paragraph take the look of words; whole paragraphs, or just the cursor, the paragraph's too. Links, notes and comments are never copied.
- **Paste and match style** (⇧⌘V): from the keyboard it takes the browser's own paste; where that key does not paste, and from the menu, it reads the clipboard, which may ask for permission.
- **Tidy** (`tidy.ts`): extra spaces, empty paragraphs, typographic or straight quotes, on the selection or on the whole text. Only on the writer's command, one step to undo.
- **Suggest names** (`completion.ts`): after three letters, the rest of a character's or place's name, or of a word of the project's dictionary, shows in grey; Tab takes it. A list of words, no AI. On unless the writer turns it off.
- **Revision colours** for prose: the same colours and the same `production` settings as scripts. New text is underlined in the colour until the writer stops; it never reaches an export.
- **Insert**: page break (⇧⌘↩), date and time in the manuscript's language, special characters and the invisible ones.

## Find by formatting

The "Formatting" menu in Search: a look (bold, a link, a comment…) or one of the project's styles. With words, only where they look so, and replacing works there too; without words, every stretch with that look. Code: `selectorOf` in `src/text/search.ts`.

## In the exports

Indents, tab stops and page breaks set by hand reach PDF, Word and OpenDocument as they are (`Paragraph.direct` in `src/export/source.ts`, tests in `placement.test.ts`). HTML, EPUB and LaTeX keep indents and page breaks; a tab there is a gap of 1.25 cm. List items keep the place their list gives them. A page break on an empty line moves to the next text, past a picture or table in between.
