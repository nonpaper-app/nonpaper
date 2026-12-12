import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { isbnValid, keywordList, storePackage } from "./package";

describe("publishing packages", () => {
  it("checks ISBN-13 check digits", () => {
    expect(isbnValid("978-0-306-40615-7")).toBe(true);
    expect(isbnValid("9780306406157")).toBe(true);
    expect(isbnValid("9780306406158")).toBe(false);
    expect(isbnValid("12345")).toBe(false);
  });

  it("reads keywords one per line or separated by semicolons", () => {
    expect(keywordList("giallo storico\n Trieste ; \n\nbora")).toEqual(["giallo storico", "Trieste", "bora"]);
  });

  it("puts the files, the instructions and the details in one ZIP", () => {
    const epub = new Uint8Array([1, 2, 3]);
    const zip = unzipSync(
      storePackage({ epub }, { epub: "Libro.epub", coverJpg: "c.jpg", interior: "i.pdf", coverPdf: "c.pdf" }, { readmeName: "LEGGIMI.txt", readme: "Carica l'EPUB.", detailsName: "dati.txt", details: "Titolo\nLibro\n" }),
    );
    expect(Object.keys(zip).sort()).toEqual(["LEGGIMI.txt", "Libro.epub", "dati.txt"]);
    expect(zip["Libro.epub"]).toEqual(epub);
    expect(strFromU8(zip["LEGGIMI.txt"])).toBe("Carica l'EPUB.");
  });
});
