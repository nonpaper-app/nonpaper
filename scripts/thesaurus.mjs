// Makes public/thesaurus/{it,en}.bin from LibreOffice's MyThes thesauri:
//   node scripts/thesaurus.mjs <folder with th_it_IT_v2.dat and th_en_US_v2.dat>
// from https://github.com/LibreOffice/dictionaries (it_IT, en). Licences: public/thesaurus/LICENSES.md.
// What changes: one line a word ("word|synonym,synonym;synonym,synonym", a group for each meaning), without
// broader terms, related terms and opposites; gzip, under a neutral extension so that no server unpacks it.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const dir = process.argv[2];
for (const [lang, file] of [["it", "th_it_IT_v2.dat"], ["en", "th_en_US_v2.dat"]]) {
  const lines = readFileSync(`${dir}/${file}`, "utf8").split(/\r?\n/);
  const words = new Map();
  for (let i = 1; i < lines.length; ) {
    const [word, n] = lines[i++].split("|");
    const count = Number(n) || 0;
    if (!word) continue;
    const key = word.toLowerCase();
    const groups = words.get(key) ?? [];
    for (let k = 0; k < count; k++) {
      const [kind, ...rest] = (lines[i++] ?? "").split("|");
      void kind;
      const syn = [...new Set(rest.map((s) => s.trim()).filter((s) => s && !/\((generic|related|similar) term\)|\(antonym\)/.test(s) && s.toLowerCase() !== key && !/[,;|]/.test(s)))];
      if (syn.length && !groups.includes(syn.join(","))) groups.push(syn.join(","));
    }
    if (groups.length) words.set(key, groups);
  }
  const text = [...words].map(([w, g]) => `${w}|${g.join(";")}`).join("\n");
  const bytes = gzipSync(Buffer.from(text), { level: 9 });
  writeFileSync(new URL(`../public/thesaurus/${lang}.bin`, import.meta.url), bytes);
  console.log(lang, words.size, "words", (bytes.length / 1024).toFixed(0), "KB");
}
