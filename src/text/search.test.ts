// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { findInDocs, replaceInHtml } from "./search";

describe("findInDocs", () => {
  const docs = {
    a: "<p>Il gatto dorme. Un <em>gatto</em> nero.</p><p>Gattopardo e GATTO.</p>",
    b: "<h1>Titolo</h1><p>Nessun animale qui.</p>",
  };

  it("returns nothing for an empty query", () => {
    expect(findInDocs(docs, "", {})).toEqual([]);
  });

  it("finds matches in text content, case-insensitive by default, with context", () => {
    const found = findInDocs(docs, "gatto", {});
    expect(found.map((m) => [m.docId, m.index, m.match])).toEqual([
      ["a", 0, "gatto"],
      ["a", 1, "gatto"],
      ["a", 2, "Gatto"],
      ["a", 3, "GATTO"],
    ]);
    expect(found[1]).toMatchObject({ before: "Il gatto dorme. Un ", after: " nero." });
  });

  it("honours caseSensitive and wholeWord", () => {
    expect(findInDocs(docs, "gatto", { caseSensitive: true })).toHaveLength(2);
    expect(findInDocs(docs, "gatto", { wholeWord: true }).map((m) => m.match)).toEqual(["gatto", "gatto", "GATTO"]);
  });

  it("does not match markup, and matches across inline nodes in the same block", () => {
    expect(findInDocs({ x: '<p class="gatto">niente</p>' }, "gatto", {})).toEqual([]);
    expect(findInDocs({ x: "<p>un<span>'altro</span> giorno</p>" }, "un'altro", {})).toHaveLength(1);
    expect(findInDocs({ x: "<p>fine</p><p>riga</p>" }, "finer", {})).toEqual([]);
    expect(findInDocs({ x: "<p>fine<br>riga</p>" }, "finer", {})).toEqual([]);
  });

  it("treats regex specials literally", () => {
    expect(findInDocs({ x: "<p>Costa 3.50 (circa)?</p>" }, "(circa)?", {})).toHaveLength(1);
    expect(findInDocs({ x: "<p>Costa 3x50</p>" }, "3.50", {})).toEqual([]);
  });
});

describe("replaceInHtml", () => {
  it("replaces all matches keeping markup", () => {
    const r = replaceInHtml('<p>Il gatto e un <em class="x">gatto</em>.</p>', "gatto", "cane", {});
    expect(r).toEqual({ html: '<p>Il cane e un <em class="x">cane</em>.</p>', count: 2 });
  });

  it("replaces only the chosen indexes, matching findInDocs", () => {
    const html = "<p>uno uno</p><p>uno</p>";
    const idx = findInDocs({ d: html }, "uno", {}).map((m) => m.index);
    expect(idx).toEqual([0, 1, 2]);
    expect(replaceInHtml(html, "uno", "due", { only: [1, 2] })).toEqual({ html: "<p>uno due</p><p>due</p>", count: 2 });
  });

  it("escapes the replacement and does not interpret $ patterns", () => {
    const r = replaceInHtml("<p>prezzo</p>", "prezzo", "<b>$&</b> & co", {});
    expect(r.html).toBe("<p>&lt;b&gt;$&amp;&lt;/b&gt; &amp; co</p>");
  });

  it("replaces a match spanning inline nodes into the first node", () => {
    const r = replaceInHtml("<p>un<span>'altro</span> giorno</p>", "un'altro", "un altro", {});
    expect(r).toEqual({ html: "<p>un altro<span></span> giorno</p>", count: 1 });
  });

  it("handles several matches in the same text node and whole words", () => {
    const r = replaceInHtml("<p>ah ahah ah</p>", "ah", "oh", { wholeWord: true });
    expect(r).toEqual({ html: "<p>oh ahah oh</p>", count: 2 });
  });

  it("leaves the html alone when nothing matches", () => {
    expect(replaceInHtml("<p>x</p>", "y", "z", {})).toEqual({ html: "<p>x</p>", count: 0 });
    expect(replaceInHtml("<p>x</p>", "", "z", {})).toEqual({ html: "<p>x</p>", count: 0 });
  });
});
