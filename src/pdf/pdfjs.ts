import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// pdf.js (Apache-2.0) reads PDFs in the browser, in a worker: no file leaves the computer.
GlobalWorkerOptions.workerSrc = workerUrl;

/** `fonts`: also the names of the fonts, the only place a PDF says what is in italics. */
export function loadPdf(src: string, fonts = false): Promise<PDFDocumentProxy> {
  return getDocument({ url: src, fontExtraProperties: fonts }).promise;
}

/** The text of each page, for search and for the AI. */
export async function pageTexts(pdf: PDFDocumentProxy): Promise<string[]> {
  const out: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    out.push(tc.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : "") : "")).join(""));
  }
  return out;
}

/** Case- and accent-insensitive comparison: «perche» matches «perché». */
export function fold(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
