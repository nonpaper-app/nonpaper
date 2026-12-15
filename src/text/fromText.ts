/** Cuts at a word, without the punctuation left hanging. */
const cut = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max + 1).replace(/\s+\S*$/, "").replace(/[\s,;:–—-]+$/, ""));

/** A title and a synopsis made of the first words of a text: the writer's own, nothing is invented. */
export function fromText(text: string): { title: string; synopsis: string } | null {
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (!lines.length) return null;
  const sentence = lines[0].match(/^.+?[.!?…](?=["»”']?(\s|$))/u)?.[0] ?? lines[0];
  const title = cut(sentence, 60).replace(/[.…]+$/, "");
  const all = lines.join(" ");
  let synopsis = "";
  for (const s of all.match(/[^.!?…]+[.!?…]*["»”']?\s*/gu) ?? [all]) {
    if (synopsis && (synopsis + s).trimEnd().length > 240) break;
    synopsis += s;
  }
  return { title, synopsis: cut(synopsis.trim(), 300) };
}
