import { PDFDocument } from "pdf-lib";

/**
 * Puts the front cover (a JPEG from Book › Cover) on a first page of its own, the size of the book's pages,
 * for a PDF to read or share. Print interiors never get it: printers want the cover as a separate file.
 */
export async function withCoverPage(pdf: Uint8Array, jpeg: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const { width, height } = doc.getPage(0).getSize();
  const image = await doc.embedJpg(jpeg);
  const scale = Math.min(width / image.width, height / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  const page = doc.insertPage(0, [width, height]);
  page.drawImage(image, { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h });
  return doc.save();
}
