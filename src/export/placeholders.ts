import { replaceAcross } from "./compile";
import type { Chapter, ExportSource, Replacement, Run } from "./source";

/**
 * Words that stand for something known only when the book is made: <$title>, <$wordcount>, <$chapter>...
 * The writer types them in the text, in a title or on the copyright page; they are worked out on export.
 * One the list does not know stays as it was typed.
 */
export const placeholders = ["title", "author", "wordcount", "wordcount:1000", "charcount", "date", "year", "chapter", "chapter:roman", "chaptertitle", "part", "part:roman", "parttitle"] as const;
export const placeholderTag = (name: string) => `<$${name}>`;

export function roman(n: number): string {
  let out = "";
  for (const [v, s] of [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as const) while (n >= v) (out += s), (n -= v);
  return out;
}

/** A folder that holds only folders, in sources made without section types. */
const isPart = (c: Chapter, next?: Chapter) => (c.level ? c.level === "part" : !!c.title && !c.matter && !c.scenes.length && !!next && !next.matter && next.depth > c.depth);

/** Where each chapter stands in the book: its number, its part's, and their titles. */
export function standings(chapters: Chapter[]) {
  let chapter = 0;
  let part = 0;
  let chapterTitle = "";
  let partTitle = "";
  return chapters.map((c, i) => {
    if (!c.matter && c.title) {
      if (isPart(c, chapters[i + 1])) {
        part++;
        partTitle = c.title;
        chapterTitle = "";
      } else {
        chapter++;
        chapterTitle = c.title;
      }
    }
    return c.matter ? { chapter: 0, part: 0, chapterTitle: "", partTitle: "" } : { chapter, part, chapterTitle, partTitle };
  });
}

/** The value of every placeholder at one point of the book. */
export function placeholderValues(src: ExportSource, at: ReturnType<typeof standings>[number]) {
  const nf = new Intl.NumberFormat(src.language);
  const day = src.today ?? new Date();
  const tag = /<\$([a-z]+)(?::([a-z0-9]+))?>/g;
  let chars: number | undefined;
  const count = (n: number, round?: string) => nf.format(Number(round) > 0 ? Math.round(n / Number(round)) * Number(round) : n);
  const nth = (n: number, how?: string) => (n ? (how === "roman" ? roman(n) : String(n)) : "");
  const value = (name: string, how?: string): string | undefined => {
    switch (name) {
      case "title":
        return src.title;
      case "author":
        return src.author;
      case "wordcount":
        return count(src.words, how);
      case "charcount":
        chars ??= src.chapters.filter((c) => !c.matter).reduce((n, c) => n + c.scenes.reduce((m, s) => m + s.paragraphs.reduce((k, p) => k + p.runs.reduce((q, r) => q + r.text.length, 0), 0), 0), 0);
        return count(chars, how);
      case "date":
        return day.toLocaleDateString(src.language, { day: "numeric", month: "long", year: "numeric" });
      case "year":
        return String(day.getFullYear());
      case "chapter":
        return nth(at.chapter, how);
      case "chaptertitle":
        return at.chapterTitle.replace(tag, "").trim();
      case "part":
        return nth(at.part, how);
      case "parttitle":
        return at.partTitle.replace(tag, "").trim();
    }
  };
  /** The replacements a text needs: one for each placeholder in it. */
  return (text: string): Replacement[] =>
    text.includes("<$")
      ? [...new Set([...text.matchAll(tag)].map((m) => m[0]))].flatMap((find) => {
          const [, name, how] = new RegExp(tag.source).exec(find)!;
          const replace = value(name, how);
          return replace === undefined ? [] : [{ find, replace }];
        })
      : [];
}

const inText = (s: string, of: (t: string) => Replacement[]) => replaceAcross([s], of(s))[0];

/** The whole book with its placeholders worked out. */
export function resolvePlaceholders(src: ExportSource): ExportSource {
  const at = standings(src.chapters);
  return {
    ...src,
    chapters: src.chapters.map((c, i) => {
      const of = placeholderValues(src, at[i]);
      const runs = (rs: Run[]): Run[] => {
        const reps = of(rs.map((r) => r.text).join(""));
        const texts = reps.length ? replaceAcross(rs.map((r) => r.text), reps) : undefined;
        return rs.map((r, k) => ({ ...r, ...(texts && { text: texts[k] }), ...(r.note !== undefined && { note: inText(r.note, of) }) })).filter((r, k) => r.text || r.note !== undefined || !rs[k].text);
      };
      return {
        ...c,
        title: inText(c.title, of),
        scenes: c.scenes.map((s) => ({
          ...s,
          title: inText(s.title, of),
          paragraphs: s.paragraphs.map((p) => ({ ...p, runs: runs(p.runs), ...(p.table && { table: { ...p.table, rows: p.table.rows.map((r) => r.map(runs)) } }) })),
        })),
      };
    }),
  };
}
