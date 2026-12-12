/**
 * The EAN-13 barcode of a book's ISBN ("Bookland"), drawn by Nonpaper for printers that do not add one.
 * Bar patterns from GS1 General Specifications, section 5.2.1.2 (number sets A, B and C).
 */

const A = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const B = A.map((p) => [...p].map((c) => (c === "0" ? "1" : "0")).reverse().join(""));
const C = A.map((p) => [...p].map((c) => (c === "0" ? "1" : "0")).join(""));
/** Which set (A or B) each of the six left digits uses, chosen by the first digit. */
const PARITY = ["AAAAAA", "AABABB", "AABBAB", "AABBBA", "ABAABB", "ABBAAB", "ABBBAA", "ABABAB", "ABABBA", "ABBABA"];

/** The 13 digits of an ISBN-13, without hyphens or spaces. */
export const isbnDigits = (isbn: string) => isbn.replace(/[\s-]/g, "");

/** The 95 modules of the barcode, "1" a bar and "0" a space: guard, 6 digits, centre, 6 digits, guard. */
export function ean13Modules(digits: string): string {
  if (!/^\d{13}$/.test(digits)) throw new Error("EAN-13 needs 13 digits");
  const d = [...digits].map(Number);
  const parity = PARITY[d[0]];
  let out = "101";
  for (let i = 1; i <= 6; i++) out += (parity[i - 1] === "A" ? A : B)[d[i]];
  out += "01010";
  for (let i = 7; i <= 12; i++) out += C[d[i]];
  return out + "101";
}

/** ISBN 978-88-04-12345-6 style: hyphens only where the writer typed them, else grouped by the prefix. */
export const isbnLabel = (isbn: string) => `ISBN ${isbn.trim().includes("-") ? isbn.trim() : isbnDigits(isbn)}`;
