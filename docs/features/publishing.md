# Covers, publishing and connections

Code: `src/cover/`, `src/publish/`, `src/integrations/`, `src-tauri/src/handoff.rs`.

## Covers (12 December 2026)

Book › Cover. The writer's picture, one made by an image model, or none; the words set in the book's typefaces (`src/cover/`).

**Two outputs.**
- **Ebook front**: 1,600 × 2,560 px JPEG, KDP's ideal size. It also goes into the EPUB (`cover-image`, a cover page before the title page, `accessMode visual` with alt text).
- **Print spread**: back, spine and front with 0.125 in (3.2 mm) bleed, drawn at 300 dpi into a PDF of the exact size, with TrimBox and BleedBox set. The back cover keeps a white area for the barcode, as printers ask.

**Measured per platform** (`src/cover/spec.ts`, from their own documentation, checked 12 December 2026). Pages and trim come from the book's print layout (Export › PDF), so the spine follows the text.

| | Spine | Text on the spine | Barcode area |
|---|---|---|---|
| Amazon KDP | pages × 0.002252 in (white), 0.0025 (cream), 0.002347 (colour) | from 79 pages | 2 × 1.2 in, 0.25 in from the edges |
| IngramSpark | from its calculator: it publishes no paper thickness, the writer copies the width | from 48 pages | 1.75 × 1 in |
| Lulu | pages ÷ 444 + 0.06 in | over 80 pages | not stated; KDP's, the larger |

Page counts are rounded up to even. Under 300 dpi the panel warns that the picture may print soft.

**The cover illustrator** (`src/ai/coverArt.ts`). The writer picks who draws in Settings › Images:

| Provider | Cost | Notes |
|---|---|---|
| OpenAI Images (`gpt-image-2.6-*`) | paid, GPT key | works from the browser; base64 answer |
| Gemini images ("Nano Banana", `/v1beta/interactions`) | paid only: no free tier for images | refuses browser calls: desktop app |
| FLUX (Black Forest Labs) | paid, own key | asynchronous (poll until Ready); refuses browser calls: desktop app |
| On the computer: Draw Things, Forge, Automatic1111 | free, nothing leaves the computer | Automatic1111 API, `http://127.0.0.1:7860` by default |

- The prompt always says: no text, letters, logos; calm space for the title. Image models misspell letters, and the book's words are the writer's.
- Model names are defaults the writer can overwrite: they change every few months (`gpt-image-1` and Imagen were shut down in 2026).
- The desktop app sends these calls through the Tauri HTTP plugin (`src/desktop/http.ts`), limited to the hosts listed in `src-tauri/capabilities/default.json`.
- **KDP disclosure.** KDP asks to declare AI-generated content, and says it includes "cover and interior images and artwork", even after edits. When the kept picture is AI-made and the platform is KDP, the panel reminds the writer; the AI log and the certificate record it (role "cover").

**Done for print (12 December 2026).**
- **IngramSpark gets a PDF/X-1a:2003** (`printCoverPdf(…, { cmyk: true })`): PDF 1.4, one CMYK image, no transparency, output intent "CGATS TR 001" (U.S. Web Coated SWOP), trim and bleed boxes, document ID. RGB becomes CMYK with grey component replacement and total ink kept within 240%, Ingram's limit; there is no ICC transform, so a proof copy shows the true colours. Checked with Ghostscript (`inkcov`, rendering). KDP and Lulu keep the RGB PDF they ask for.
- **ISBN barcode** (`src/cover/ean13.ts`): EAN-13 from the print ISBN, at 100% (0.33 mm modules, quiet zones), black on the white area, readable digits above and below. Optional: KDP and Ingram can add their own. Checked by the browser's barcode reader.
- **Spine direction**: top to bottom, or bottom to top as on many Italian, French and German books.
- **The cover as the first page** of the PDF and DOCX exports (a reading copy); never in print interiors, which printers want without it.

Still to do: an ICC-based CMYK conversion; the interior PDF as PDF/X for IngramSpark (today a plain PDF with embedded fonts).

## Publishing (12 December 2026)

Book › Publish (`src/publish/`, `src/components/PublishPanel.tsx`).

**No automatic upload, by choice.** We checked the official documentation of every store:
- Amazon KDP, Kobo Writing Life, Draft2Digital and StreetLib have no public upload API: web forms only. KDP also limits uploads to 2 titles per format per week. Automating their websites would break their terms and put the writer's account at risk.
- Google Play Books takes ONIX feeds from a server the publisher hosts. Apple Books takes deliveries through its Transporter tool. PublishDrive has a distribution API, still to confirm with them. Lulu has a Print API, but for printing and shipping orders, not for publishing to its store.

**What Nonpaper does instead: one package per store**, a ZIP with the files under plain names, a README with the steps, and "book details" ready to paste (title, subtitle, author, language, ISBN, keywords, categories, description, the answer to KDP's AI question).

| Store | Files |
|---|---|
| Amazon KDP | EPUB, ebook cover JPG, interior PDF, full cover PDF |
| IngramSpark | EPUB, ebook cover JPG, plain interior PDF with embedded fonts, full cover PDF/X-1a in CMYK |
| Lulu | interior PDF, full cover PDF |
| Other ebook stores (Draft2Digital, StreetLib, Kobo, Google Play, Apple) | EPUB, ebook cover JPG |

Before packing, the panel checks the author and description, the KDP keyword limit, the ISBN, the interior layout and the cover. The store selected in Publish sets the full cover's geometry and color mode. IngramSpark requires the measured spine width before the package or standalone print cover can be saved. The cover preview uses an estimate until the user enters the measurement. Store details are saved with the project (`settings.publish`). The description comes from the writer or, when left empty, from the back cover.

**Blogs and social** (done 12 December 2026, `src/integrations/posting.ts`, Book › Publish › Share). The writer's own text (an excerpt, an announcement; it starts from the store description or the back cover, never from the AI):
- **WordPress**: a *draft* through the REST API (`/wp-json/wp/v2/posts`), with an application password.
- **Ghost**: a *draft* through the Admin API, with a custom integration's Admin API key signed into a 5-minute HS256 token (`aud: /admin/`, `Accept-Version: v5.0`).
- **Medium and Substack**: Book › Publish offers separate buttons to copy the title and text and open the platform. The writer pastes, reviews and publishes there. These options work without account details in Nonpaper.
- **Mastodon**: a public post (`/api/v1/statuses`, token with `write:statuses`), 500 characters.
- **Bluesky**: a post through the AT Protocol (`createSession` with an app password, then `createRecord`), 300 graphemes, links marked as facets in UTF-8 bytes.

WordPress and Ghost only get drafts, published by the writer from their site; social posts go out at once, so the button asks to confirm. WordPress and Ghost often refuse browser calls (CORS): they work in the desktop app, whose HTTP plugin may now reach any https address, since blogs and Mastodon servers are the writer's own. WordPress supports both pretty `/wp-json/` URLs and the `rest_route` fallback used when permalinks are plain. The API calls have been exercised against local WordPress and Ghost instances; live hosted accounts still need a check. Medium and Substack use the manual handoff above. Instagram and X are closed, paid or deprecated.

## Connections: Kindle, Calibre, Zotero (12 December 2026)

- **Send to Kindle.** Amazon has no public API: only e-mail (to the device's @kindle.com address, from an approved sender; EPUB yes, MOBI no longer, 50 MB) or its web page. The desktop app writes the EPUB to a temporary folder, shows it in Finder and opens amazon.it/sendtokindle (amazon.com for English), where the writer drags it. The browser saves it and opens the page.
- **Calibre.** The desktop app runs `calibredb add` (`src-tauri/src/handoff.rs`) and the book lands in the writer's library. While Calibre is open its library is locked: then the EPUB is opened with Calibre, which adds it from its own window. A Rust test adds a real EPUB with the installed `calibredb` to a throwaway library (calibre 8.10; its messages are translated, so an open Calibre window is detected by process, not by text). In the browser the EPUB is saved, to open with Calibre.
- **Zotero** (`src/integrations/zotero.ts`), read only. Search the library from Research › Zotero, then add a reference as a research note (bibliography entry, abstract, link) or copy its citation, in the CSL style the writer chooses. Two sources:
  - Zotero 7+ on the computer, through its local API at `localhost:23119`, which needs "Allow other applications…" in Zotero's settings;
  - zotero.org, with the user ID and a read-only key.

  **Cite** puts the work at the cursor of the open text: a footnote in note styles, the citation in brackets in author–date styles (see [essays.md](essays.md)).
