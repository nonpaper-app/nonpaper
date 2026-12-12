import { strToU8, zipSync, type Zippable } from "fflate";

/**
 * Publishing packages. No store we checked lets an independent author upload a book through a public API
 * (Amazon KDP, Kobo, Draft2Digital, StreetLib: web forms only; see docs/VISION.md "Publishing"), and
 * automating their websites would break their terms. So Nonpaper prepares everything a store asks for,
 * named and checked, with the details ready to paste: uploading takes minutes.
 */

export type Store = "kdp" | "ingram" | "lulu" | "ebook";
export const stores: Store[] = ["kdp", "ingram", "lulu", "ebook"];

/** What each store takes. "ebook": Draft2Digital, StreetLib, Kobo, Google Play Books, Apple Books. */
export const storeFiles: Record<Store, FileKind[]> = {
  kdp: ["epub", "coverJpg", "interior", "coverPdf"],
  ingram: ["epub", "coverJpg", "interior", "coverPdf"],
  lulu: ["interior", "coverPdf"],
  ebook: ["epub", "coverJpg"],
};

export type FileKind = "epub" | "coverJpg" | "interior" | "coverPdf";

export const storeUrls: Record<Store, string> = {
  kdp: "https://kdp.amazon.com/",
  ingram: "https://myaccount.ingramspark.com/",
  lulu: "https://www.lulu.com/create",
  ebook: "https://www.draft2digital.com/",
};

/** Book details a store form asks for, saved with the project. */
export interface PublishInfo {
  /** The description on the store page; empty: the back-cover text. */
  description: string;
  /** Up to seven keywords or short phrases (KDP's limit), one per line. */
  keywords: string;
  /** Categories (BISAC on most stores), one per line. */
  categories: string;
  isbnEbook: string;
  isbnPrint: string;
}

export const publishDefault: PublishInfo = { description: "", keywords: "", categories: "", isbnEbook: "", isbnPrint: "" };

export const keywordList = (k: string) =>
  k
    .split(/\n|;/)
    .map((s) => s.trim())
    .filter(Boolean);

/** ISBN-13 check digit (ISO 2108): a mistyped ISBN is caught before a store rejects it. */
export function isbnValid(isbn: string): boolean {
  const d = isbn.replace(/[\s-]/g, "");
  if (!/^97[89]\d{10}$/.test(d)) return false;
  const sum = [...d.slice(0, 12)].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(d[12]);
}

export interface PackageText {
  /** Name of the instructions file, e.g. "LEGGIMI.txt". */
  readmeName: string;
  readme: string;
  detailsName: string;
  details: string;
}

/** The ZIP for one store: its files under plain names, the instructions and the details to paste. */
export function storePackage(files: Partial<Record<FileKind, Uint8Array>>, names: Record<FileKind, string>, text: PackageText): Uint8Array {
  const zip: Zippable = {
    [text.readmeName]: strToU8(text.readme),
    [text.detailsName]: strToU8(text.details),
  };
  for (const [kind, bytes] of Object.entries(files) as [FileKind, Uint8Array][]) if (bytes) zip[names[kind]] = [bytes, { level: 0 }];
  return zipSync(zip, { level: 6 });
}
