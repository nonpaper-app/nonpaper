// Builds the website (nonpaper.github.io) into dist-site/:
//   /            English
//   /it/         Italian
//   /app/        the web app itself (from `pnpm build`, copied if dist/ exists)
// Usage: node site/build.mjs   (after `pnpm build` to include the app)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(root, "dist-site");
const REPO = process.env.NONPAPER_REPO ?? "https://github.com/nonpaper/nonpaper";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const tree = `<span class="d">Il guardiano del faro.non/</span>
  project.json
  notebook.json      boards.json
  <span class="d">manuscript/</span>
    <span class="d">01-parte-prima-la-bora/</span>
      <span class="d">01-capitolo-1/</span>
        01-il-molo.md
        02-la-tabaccheria.md
  <span class="d">research/</span>  <span class="d">characters/</span>  <span class="d">places/</span>
  <span class="d">maps/</span>      <span class="d">drawings/</span>    <span class="d">media/</span>`;

const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 10h12v44H10z"/><path d="M22 10 54 54H42L10 10z" opacity=".45"/><path d="M42 10h12v44H42z"/></svg>`;

// Storyboard sketches (viewBox 160×90), drawn stroke by stroke on screen.
const SKETCHES = [
  ["M0 62H160", "M98 62 102 24H110L114 62", "M100 24V16H112V24", "M8 22q20-6 40 0", "M18 34q20-6 40 0", "M0 74q10-4 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0"],
  ["M0 72H160", "M76 32a6 6 0 1 1-12 0a6 6 0 1 1 12 0", "M70 38 68 58M68 58 62 72M68 58 74 72M69 45 58 50M69 45 82 41", "M112 72V18H160", "M28 72V26q0-8 9-9"],
  ["M58 90q-4-42 20-54q26-8 32 20q4 18-6 34", "M64 38q22-20 50-4M60 40H118", "M92 50h7", "M101 54l4 9h-6", "M104 70h16", "M122 64q8-9 0-17t2-19"],
  ["M56 78H104", "M60 70h40l-6-40H66z", "M66 30l14-12 14 12", "M52 36 40 32M108 36l12-4M80 12V4"],
];

const proofPara = (text, fixes) =>
  esc(text).replace(/\{(\d)\}/g, (_, n) => {
    const f = fixes[n];
    return `<span class="fix" data-i="${n}" data-decision="${f.decision}"><span class="from">${esc(f.from)}</span><span class="to">${esc(f.to)}</span></span>`;
  });
const bookPara = (text, fixes) =>
  esc(text).replace(/\{(\d)\}/g, (_, n) => esc(fixes[n].decision === "accept" ? fixes[n].to : fixes[n].from));
const words = (text) =>
  esc(text).split(" ").map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(" ");

function stage(t) {
  const s = t.story;
  const tabs = s.views.map((v, i) => `<button type="button" data-go="${i + 1}">${esc(v)}</button>`).join("");
  const cards = s.fixes.map((f, i) => `
        <div class="pcard" data-i="${i}">
          <p class="kind">${esc(f.kind)}</p>
          <p class="change"><s>${esc(f.from)}</s> <span aria-hidden="true">›</span> ${esc(f.to)}</p>
          ${f.note ? `<p class="note">${esc(f.note)}</p>` : ""}
          <p class="acts"><span class="b ${f.decision === "accept" ? "go" : ""}" data-act="accept">${esc(s.accept)}</span><span class="b ${f.decision === "leave" ? "go" : ""}" data-act="leave">${esc(s.leave)}</span></p>
          <p class="done"><span class="ok">${esc(s.accepted)}</span><span class="kept">${esc(s.left)}</span></p>
        </div>`).join("");
  const script = s.script.map(([k, v], i) => {
    const key = i === 0 ? ' data-k="title"' : i === 1 ? ' data-k="p1"' : i === 4 ? ' data-k="p2"' : i === 7 ? ' data-k="p3"' : "";
    return `<p class="${k}" style="--n:${i}"${key}>${esc(v)}</p>`;
  }).join("\n          ");
  const shots = s.shots.map(([n, kind, desc, dur], i) => `
          <figure class="shot" style="--n:${i}" data-k="${["p1", "p2", "p3", "panel"][i]}">
            <svg viewBox="0 0 160 90" aria-hidden="true">${SKETCHES[i].map((d, k) => `<path pathLength="1" style="--k:${k}" d="${d}"/>`).join("")}</svg>
            <figcaption><b>${n}</b> ${esc(kind)}<span>${esc(desc)}</span><i>${esc(dur)}</i></figcaption>
          </figure>`).join("");
  const answers = s.answers.map(([who, text, src], i) => `
          <div class="ans" style="--d:${[0.5, 2.1, 3.5][i]}s" data-k="p${i + 1}">
            <p class="who">${esc(who)}${i === 0 ? `<span class="save"><span>${esc(s.save)}</span><span>${esc(s.saved)}</span></span>` : ""}</p>
            <p class="txt">${words(text)}</p>
            ${src ? `<p class="src">${esc(src)}</p>` : ""}
          </div>`).join("");
  return `
<div class="stage">
  <div class="stage-box">
    <div class="win" data-step="0">
      <div class="chrome">
        <span class="mark">${LOGO}<b>nonpaper</b><i>${esc(s.project)}</i></span>
        <span class="tabs" role="group" aria-label="${esc(s.viewsLabel)}">${tabs}</span>
      </div>
      <div class="layers" aria-hidden="true">
        <section class="layer l0 on">
          <p class="typed" data-k="p1"><span class="ty">${esc(s.typed)}</span><span class="caret"></span></p>
        </section>

        <section class="layer l1">
          <div class="desk">
            <div class="sheet">
              <h3 data-k="title">${esc(s.scene)}</h3>
              <p class="meta">${esc(s.sceneMeta)}</p>
              ${s.paras.map((p, i) => `<p data-k="p${i + 1}">${proofPara(p, s.fixes)}</p>`).join("\n              ")}
            </div>
          </div>
          <aside class="proof" data-k="panel">
            <p class="ph">${esc(s.proofTitle)} <span class="count">3</span></p>
            <p class="hint">${esc(s.proofHint)}</p>${cards}
          </aside>
          <svg class="cursor" viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10 19z"/></svg>
        </section>

        <section class="layer l2">
          <div class="board">
            <p class="bh" data-k="title"><b>${esc(s.chapter)}</b> ${esc(s.chapterSub)}</p>
            <div class="cards">
              ${s.cards.map(([title, text, status], i) => `<div class="card" data-k="p${i + 1}"><p class="ct"><b>${i + 1}</b> ${esc(title)}</p><p class="cx">${esc(text)}</p><p class="cs">${esc(status)}</p></div>`).join("\n              ")}
            </div>
            <div class="notes" data-k="panel">
              ${s.postits.map((n, i) => `<p class="postit" style="--n:${i}">${esc(n)}</p>`).join("")}
            </div>
          </div>
        </section>

        <section class="layer l3">
          <div class="script">
          ${script}
          </div>
        </section>

        <section class="layer l4">
          <div class="sb">
            <p class="sbh" data-k="title"><b>${esc(s.storyboardTitle)}</b><span class="playbtn">${esc(s.play)}</span></p>
            <div class="shots">${shots}
            </div>
          </div>
        </section>

        <section class="layer l5">
          <div class="dim"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
          <aside class="research" data-k="panel">
            <p class="rh">${esc(s.researchTitle)}<span>${esc(s.sample)}</span></p>
            <p class="q" data-k="title">${esc(s.question)}</p>${answers}
            <p class="ask">${esc(s.ask)}</p>
          </aside>
        </section>

        <section class="layer l6">
          <div class="spread">
            <div class="pg left" data-k="panel"><p class="part">${esc(s.part)}</p><p class="pt">${esc(s.partTitle)}</p><p class="num">${s.pageLeft}</p></div>
            <div class="pg right">
              <p class="cn">${s.chapterN}</p>
              <p class="ctitle" data-k="title">${esc(s.scene)}</p>
              ${s.paras.map((p, i) => `<p class="bp" data-k="p${i + 1}">${bookPara(p, s.fixes)}</p>`).join("\n              ")}
              <p class="num">${s.pageRight}</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</div>`;
}

function page(t) {
  const r = t.root;
  const app = `${r}app/?lang=${t.lang}`;
  const s = t.story;
  const steps = s.steps.map(([h, p], i) => `
    <div class="step" id="step-${i + 1}" data-step="${i + 1}">
      <h2>${esc(h)}</h2>
      <p>${esc(p)}</p>
    </div>`).join("");
  return `<!DOCTYPE html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.title)}</title>
<meta name="description" content="${esc(t.description)}">
<meta name="theme-color" content="#ffffff">
<meta property="og:title" content="${esc(t.title)}">
<meta property="og:description" content="${esc(t.description)}">
<meta property="og:image" content="${r}img/${t.lang}-proof.jpg">
<link rel="alternate" hreflang="${t.otherLang}" href="${t.otherLangHref}">
<link rel="icon" type="image/svg+xml" href="${r}favicon.svg">
<link rel="preload" href="${r}fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${r}fonts/quattro.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r}site.css">
<script src="${r}site.js" defer></script>
</head>
<body>
<header class="bar">
  <a class="brand" href="${r}${t.lang === "en" ? "" : "it/"}">${LOGO}Nonpaper</a>
  <nav>
    <a href="#tour">${esc(t.navFeatures)}</a>
    <a href="${REPO}">${esc(t.navCode)}</a>
    <a href="${t.otherLangHref}" hreflang="${t.otherLang}" lang="${t.otherLang}">${esc(t.otherLangLabel)}</a>
    <a class="btn small" href="${app}">${esc(t.navTry)}</a>
  </nav>
</header>

<main>
<section class="hero">
  <span class="icon" aria-hidden="true">${LOGO}</span>
  <h1>Nonpaper</h1>
  <p class="sub">${esc(t.sub)}</p>
  <p class="ctas">
    <a class="btn" href="${app}">${esc(t.ctaTry)}</a>
    <a class="link" href="${REPO}">${esc(t.ctaCode)}</a>
  </p>
  <p class="note">${esc(t.ctaNote)}</p>
</section>

<section class="story" id="tour" aria-label="${esc(s.viewsLabel)}">
  <div class="stage-col">${stage(t)}</div>
  <div class="steps">
    <div class="step intro" data-step="0"><p>${esc(t.hint)}</p></div>${steps}
  </div>
</section>

<section class="night" aria-labelledby="night">
  <div class="night-in">
    <div class="text">
      <h2 id="night">${esc(t.nightTitle)}</h2>
      <p>${esc(t.nightText)}</p>
    </div>
    <div class="nightdemo" aria-hidden="true">
      <p class="clock"><span class="hh">20</span>:<span class="mm">50</span></p>
      <div class="mini"><p>${esc(t.nightPage)}</p><span></span><span></span><span></span><span></span></div>
    </div>
  </div>
</section>

<section class="row files" aria-labelledby="files">
  <div class="text">
    <h2 id="files">${esc(t.filesTitle)}</h2>
    <p>${esc(t.filesText)}</p>
  </div>
  <pre aria-label="${esc(t.filesTitle)}">${tree}</pre>
</section>

<section class="facts">
  <dl>
    ${t.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("\n    ")}
  </dl>
</section>

<section class="final" aria-labelledby="final">
  <h2 id="final">${esc(t.finalTitle)}</h2>
  <p>${esc(t.finalText)}</p>
  <p class="ctas"><a class="btn" href="${app}">${esc(t.ctaTry)}</a></p>
  <p class="status"><b>${esc(t.statusTitle)}.</b> ${esc(t.statusText)} <a href="${REPO}/blob/main/CONTRIBUTING.md">${esc(t.contribute)}</a></p>
</section>
</main>

<footer class="foot">
  <p>${esc(t.footer)} <a href="${REPO}">GitHub</a></p>
</footer>
</body>
</html>
`;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "it"), { recursive: true });
for (const lang of ["en", "it"]) {
  const t = JSON.parse(readFileSync(join(here, "strings", `${lang}.json`), "utf8"));
  writeFileSync(join(out, lang === "en" ? "index.html" : "it/index.html"), page(t));
}
// Only the social preview images are used now.
mkdirSync(join(out, "img"));
for (const l of ["en", "it"]) cpSync(join(here, "img", `${l}-proof.jpg`), join(out, "img", `${l}-proof.jpg`));
cpSync(join(here, "site.css"), join(out, "site.css"));
cpSync(join(here, "site.js"), join(out, "site.js"));
cpSync(join(root, "public/favicon.svg"), join(out, "favicon.svg"));
mkdirSync(join(out, "fonts"));
const fs = join(root, "node_modules/@fontsource-variable");
cpSync(join(fs, "instrument-sans/files/instrument-sans-latin-wght-normal.woff2"), join(out, "fonts/instrument-sans.woff2"));
const ff = join(root, "node_modules/@fontsource");
cpSync(join(ff, "ia-writer-quattro/files/ia-writer-quattro-latin-400-normal.woff2"), join(out, "fonts/quattro.woff2"));
cpSync(join(ff, "ia-writer-quattro/files/ia-writer-quattro-latin-700-normal.woff2"), join(out, "fonts/quattro-bold.woff2"));
cpSync(join(ff, "courier-prime/files/courier-prime-latin-400-normal.woff2"), join(out, "fonts/courier-prime.woff2"));
cpSync(join(fs, "literata/files/literata-latin-opsz-normal.woff2"), join(out, "fonts/literata.woff2"));
// GitHub Pages: serve files as they are (no Jekyll).
writeFileSync(join(out, ".nojekyll"), "");
if (existsSync(join(root, "dist/index.html"))) cpSync(join(root, "dist"), join(out, "app"), { recursive: true });
console.log(`Site built in ${out}`);
