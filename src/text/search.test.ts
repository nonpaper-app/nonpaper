// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { commentTexts, findInDocs, findInText, queryError, replaceInHtml } from "./search";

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

describe("regular expressions", () => {
  const html = "<p>Il 12 marzo e il <em>3</em> aprile. a.c</p>";
  it("finds and replaces, with groups", () => {
    expect(findInDocs({ a: html }, "\\d+ \\p{L}+", { regex: true }).map((m) => m.match)).toEqual(["12 marzo", "3 aprile"]);
    expect(replaceInHtml(html, "(\\d+) (marzo)", "$2 $1, $$", { regex: true }).html).toContain("Il marzo 12, $ e il");
    expect(findInDocs({ a: html }, "a.c").map((m) => m.match)).toEqual(["a.c"]);
    expect(replaceInHtml("<p>a</p>", "a", "$&$1").html).toBe("<p>$&amp;$1</p>");
  });
  it("never matches nothing, and works with whole words", () => {
    expect(findInDocs({ a: html }, "x*", { regex: true })).toEqual([]);
    expect(findInDocs({ a: "<p>mare maremma mari</p>" }, "mare|mari", { regex: true, wholeWord: true }).map((m) => m.match)).toEqual(["mare", "mari"]);
  });
  it("says when the expression is wrong", () => {
    expect(queryError("(aperta", { regex: true })).toBeTruthy();
    expect(queryError("a)(b", { regex: true })).toBeTruthy();
    expect(queryError("(aperta", {})).toBeNull();
    expect(queryError("ok+", { regex: true })).toBeNull();
  });
});

describe("outside the text", () => {
  it("finds in titles and notes with context", () => {
    expect(findInText("Il molo Audace", "molo")).toEqual([{ before: "Il ", match: "molo", after: " Audace" }]);
  });
  it("reads each comment once", () => {
    expect(commentTexts('<p><span data-comment="c1" data-comment-text="Da verificare">La </span><em><span data-comment="c1" data-comment-text="Da verificare">bora</span></em> <span data-comment="c2" data-comment-text="">x</span></p>')).toEqual(["Da verificare"]);
  });
});

describe("find by formatting", () => {
  const docs = { a: '<p>La <strong>bora</strong> e la <strong>bo<em>ra</em></strong> e la bora.</p><blockquote><p>bora</p></blockquote><p data-style="letter">Cara Anna</p>' };
  it("finds every stretch with a look, joined across the markup", () => {
    expect(findInDocs(docs, "", { format: "bold" }).map((m) => m.match)).toEqual(["bora", "bora"]);
    expect(findInDocs(docs, "", { format: "style:quote" }).map((m) => m.match)).toEqual(["bora"]);
    expect(findInDocs(docs, "", { format: "style:letter" }).map((m) => m.match)).toEqual(["Cara Anna"]);
    expect(findInDocs(docs, "")).toEqual([]);
  });
  it("narrows a search, and replaces only there", () => {
    expect(findInDocs(docs, "bora", { format: "bold" })).toHaveLength(2);
    expect(replaceInHtml(docs.a, "bora", "brezza", { format: "bold", only: [0] }).html).toContain("<strong>brezza</strong> e la <strong>bo<em>ra</em></strong>");
  });
});
