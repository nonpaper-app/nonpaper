// Builds the website (nonpaper-app.github.io/nonpaper) into dist-site/:
//   /            English
//   /it/         Italian
//   /guide/      the guide, in English (site/guide/en.md); /it/guida/ in Italian
//   /app/        the web app itself (from `pnpm build`, copied if dist/ exists)
// Usage: node site/build.mjs   (after `pnpm build` to include the app)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { marked } from "marked";
import { build } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(root, "dist-site");
const REPO = process.env.NONPAPER_REPO ?? "https://github.com/nonpaper-app/nonpaper";
// Absolute address of the site: social previews and search engines need full URLs.
const SITE = (process.env.NONPAPER_SITE ?? "https://nonpaper-app.github.io/nonpaper/").replace(/\/?$/, "/");

/** Every page written, for sitemap.xml: [path, alternate path in the other language, language]. */
const pages = [];

/** Canonical URL, language alternates and social preview for a page at `path` (relative to SITE, e.g. "it/guida/"). */
function seo(t, path, otherPath, title, description) {
  pages.push([path, otherPath, t.lang]);
  const en = t.lang === "en" ? path : otherPath;
  return `<link rel="canonical" href="${SITE}${path}">
<link rel="alternate" hreflang="${t.lang}" href="${SITE}${path}">
<link rel="alternate" hreflang="${t.otherLang}" href="${SITE}${otherPath}">
<link rel="alternate" hreflang="x-default" href="${SITE}${en}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Nonpaper">
<meta property="og:locale" content="${t.lang === "it" ? "it_IT" : "en_US"}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}img/${t.lang}-proof.jpg">
<meta name="twitter:card" content="summary_large_image">`;
}

// Icons: the app's own set (Lucide, ISC), taken from the icon modules' own exports and inlined.
// Loaded before the pages are written, so that a missing or reshaped icon stops the build with its name.
const ICONS = join(root, "node_modules/lucide-react/dist/esm/icons");
const iconNodes = new Map();
async function loadIcons(names) {
  for (const name of names) {
    if (iconNodes.has(name)) continue;
    const file = join(ICONS, `${name}.mjs`);
    if (!existsSync(file)) throw new Error(`Lucide icon "${name}" not found in ${ICONS}`);
    const mod = await import(pathToFileURL(file).href);
    const node = mod.__iconData?.node ?? mod.__iconNode;
    if (!Array.isArray(node)) throw new Error(`Lucide icon "${name}": no __iconData or __iconNode export (did lucide-react change its layout?)`);
    iconNodes.set(name, node);
  }
}
function icon(name) {
  const body = iconNodes.get(name).map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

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
// The page as the proofreader shows it: the marks it found, not yet decided.
const markedPara = (text, fixes) =>
  esc(text).replace(/\{(\d)\}/g, (_, n) => (fixes[n].decision === "accept" ? `<u>${esc(fixes[n].from)}</u>` : esc(fixes[n].from)));

// Small drawings of what is inside the sample project (viewBox 120×72), shown faint behind each count.
const ARTS = {
  pages: '<rect x="54" y="6" width="40" height="52" rx="2"/><rect x="62" y="12" width="40" height="52" rx="2"/><rect x="70" y="18" width="40" height="52" rx="2"/><path d="M77 30h26M77 36h26M77 42h20M77 48h24M77 54h14"/>',
  people: '<circle cx="62" cy="28" r="9"/><path d="M46 62c0-10 7-16 16-16s16 6 16 16"/><circle cx="92" cy="24" r="8"/><path d="M80 52c2-8 7-12 12-12s14 4 14 16"/>',
  places: '<path d="M40 70c6-10 2-18 10-24s14-2 20-10 4-16 12-22 18-4 28-6"/><path d="M60 36c0-6 4-10 9-10s9 4 9 10c0 7-9 14-9 14s-9-7-9-14z"/><circle cx="69" cy="36" r="2.5"/><path d="M92 20c0-4 3-7 6-7s6 3 6 7c0 5-6 10-6 10s-6-5-6-10z"/>',
  graph: '<circle cx="56" cy="22" r="6"/><circle cx="96" cy="16" r="6"/><circle cx="78" cy="50" r="6"/><circle cx="108" cy="58" r="5"/><path d="M61 25l12 20M91 19l-9 26M84 52l19 5M62 22l28-5"/>',
  sketch: '<rect x="44" y="10" width="72" height="46" rx="3"/><path d="M44 42h72M86 42l2-20h5l2 20M87 22v-4h7v4M50 22q8-3 16 0M52 30q8-3 16 0M44 50q5-2 9 0t9 0 9 0 9 0 9 0 9 0 9 0"/>',
  research: '<rect x="48" y="8" width="64" height="58" rx="4"/><path d="M56 20h40M56 32h48M56 38h40M56 50h44M56 56h30"/><circle cx="102" cy="20" r="5"/><path d="M106 24l4 4"/>',
};

const words = (text) =>
  esc(text).split(" ").map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(" ");

function stage(t) {
  const s = t.story;
  const tl = s.timeline;
  const f = s.frags;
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


        <section class="layer ltl">
          <div class="tl">
            <p class="tlh" data-k="title"><b>${esc(s.views[2])}</b><span class="modes"><span>${esc(tl.modes[0])}</span><span>${esc(tl.modes[1])}</span></span><span class="plines">${tl.lines.map((n, i) => `<i style="--c: var(--pl${i})">${esc(n)}</i>`).join("")}</span></p>
            <div class="tlb">
              <span class="rail"></span>
              ${tl.scenes.map(([d, h, title, syn, ls], i) => `<div class="sc" data-i="${i}" style="--n:${i}"${i === 1 ? ' data-k="p1"' : ""}>
                <p class="when"><b>${esc(d)}</b>${esc(h)}</p><span class="dot"></span>
                <div class="tcard"><p class="tt">${esc(title)}<span>${ls.map((l) => `<i style="--c: var(--pl${l})"></i>`).join("")}</span></p><p class="ts">${esc(syn)}</p></div>
              </div>`).join("\n              ")}
              <div class="branch" data-k="panel">
                <svg class="fork" viewBox="0 0 60 240" preserveAspectRatio="none"><path pathLength="1" d="M0 42H8Q26 42 26 60V236"/></svg>
                <p class="q"><svg viewBox="0 0 24 24"><path d="M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9"/></svg>${esc(tl.question)}</p>
                ${tl.branch.map(([title, syn], i) => `<div class="wcard" style="--n:${i}"><p class="tt">${esc(title)}</p><p class="ts">${esc(syn)}</p></div>`).join("")}
              </div>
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
  <div class="frags" aria-hidden="true">
    <p class="frag f-post" style="--tx: 60%; --ty: 10%">${esc(s.postits[0])}</p>
    <p class="frag f-date" style="--tx: 70%; --ty: 120%"><span class="pdot"></span><b>${esc(f.date)}</b>${esc(tl.scenes[2][2])}</p>
    <p class="frag f-place" style="--tx: -90%; --ty: 160%"><svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>${esc(f.place)}</p>
    <figure class="frag f-shot" style="--tx: -70%; --ty: -60%"><svg viewBox="0 0 160 90">${SKETCHES[0].map((d) => `<path d="${d}"/>`).join("")}</svg><figcaption><b>1</b> ${esc(s.shots[0][1])}</figcaption></figure>
    <p class="frag f-src" style="--tx: 20%; --ty: -200%"><svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>${esc(f.source)}</p>
    <p class="frag f-goal" style="--tx: -40%; --ty: 220%"><span class="meter"><i></i></span>${esc(f.goal)}</p>
  </div>
</div>`;
}

function page(t) {
  const r = t.root;
  const app = `${r}app/?lang=${t.lang}`;
  const s = t.story;
  const steps = s.steps.map(([h, p, points], i) => `
    <div class="step" id="step-${i + 1}" data-step="${i + 1}" >
      <p class="kicker"><span>${i + 1}</span>${esc(s.views[i])}</p>
      <h2>${esc(h)}</h2>
      <p class="lede">${esc(p)}</p>
      <ul class="points">${points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    </div>`).join("");
  return `<!DOCTYPE html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.title)}</title>
<meta name="description" content="${esc(t.description)}">
<meta name="theme-color" content="#ffffff">
${seo(t, t.lang === "en" ? "" : "it/", t.lang === "en" ? "it/" : "", t.title, t.description)}
<meta name="google-site-verification" content="X65R__V4PEyhHe5bmTT1n1G_Z5VA50oUG9Jh1x9lnX8">
<link rel="icon" type="image/svg+xml" href="${r}favicon.svg">
<link rel="preload" href="${r}fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${r}fonts/quattro.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r}site.css">
<script src="${r}site.js" defer></script>
<script src="${r}play.js" defer></script>
</head>
<body>
<header class="bar">
  <a class="brand" href="${r}${t.lang === "en" ? "" : "it/"}">${LOGO}Nonpaper</a>
  <nav>
    <a href="#tour">${esc(t.navFeatures)}</a>
    <a href="${t.guideHref}">${esc(t.navGuide)}</a>
    <a href="${REPO}">${esc(t.navCode)}</a>
    <a href="${t.otherLangHref}" hreflang="${t.otherLang}" lang="${t.otherLang}">${esc(t.otherLangLabel)}</a>
    <a class="btn small" href="${app}">${esc(t.navTry)}</a>
  </nav>
</header>

<main>
<section class="story" id="tour" aria-label="${esc(s.viewsLabel)}" data-step="0">
  <div class="stage-col">${stage(t)}</div>
  <div class="steps">
    <header class="hero step intro" data-step="0">
      <h1>${t.headline.split(/(?<=\.) /).map((l) => `<span>${esc(l)}</span>`).join(" ")}</h1>
      <p class="sub">${esc(t.sub)}</p>
      <div class="ctas" data-repo="${REPO.replace("https://github.com/", "")}">
        <a class="btn dl-main" hidden href="${REPO}/releases/latest" data-label-mac="${esc(t.dlForMac)}" data-label-windows="${esc(t.dlForWindows)}" data-label-linux="${esc(t.dlForLinux)}">${esc(t.ctaDownload)}</a>
        <a class="btn try" href="${app}">${esc(t.ctaTry)}</a>
      </div>
      <p class="dl-links" hidden><span class="dl-version" data-text="${esc(t.dlVersion)}"></span> <span class="dl-also" data-none="${esc(t.dlAvailable)}">${esc(t.dlOthers)}</span>
        <a data-asset="_aarch64.dmg" href="${REPO}/releases/latest">${esc(t.dlMacArm)}</a>
        <a data-asset="_x64.dmg" href="${REPO}/releases/latest">${esc(t.dlMacIntel)}</a>
        <a data-asset="-setup.exe" href="${REPO}/releases/latest">${esc(t.dlWindows)}</a>
        <a data-asset=".AppImage" href="${REPO}/releases/latest">${esc(t.dlLinux)}</a>
        <a data-asset=".deb" href="${REPO}/releases/latest">${esc(t.dlLinuxDeb)}</a>
      </p>
      <p class="dl-help" hidden data-mac="${esc(t.dlFirstMac)}" data-windows="${esc(t.dlFirstWindows)}" data-linux="${esc(t.dlFirstLinux)}"><span></span> <a href="${t.guideHref}#${t.lang === "it" ? "installare" : "installing"}">${esc(t.dlHow)}</a></p>
      <p class="note">${esc(t.ctaNote)} <a href="${REPO}">${esc(t.ctaCode)}</a></p>
      <p class="research-jump"><a class="link" href="#research-tools">${esc(t.researchShowcase.jump)}</a></p>
      <p class="scroll-hint">${esc(t.hint)}</p>
    </header>${steps}
  </div>
</section>

${researchShowcase(t)}

<section class="looks" aria-labelledby="looks" data-look="0">
  <div class="looks-head">
    <div>
      <h2 id="looks">${esc(t.looks.title)}</h2>
      <p>${esc(t.looks.text)}</p>
    </div>
    <div class="seg" role="radiogroup" aria-label="${esc(t.looks.label)}">${t.looks.names.map((n, i) => `<button type="button" role="radio" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-look="${i}">${esc(n)}</button>`).join("")}</div>
  </div>
  <div class="ldesk" aria-hidden="true">
    <div class="lsheet">
      <p class="lt">${esc(s.scene)}</p>
      <p class="lm">${esc(s.sceneMeta)}</p>
      ${s.paras.map((p) => `<p>${bookPara(p, s.fixes)}</p>`).join("\n      ")}
    </div>
  </div>
</section>

${formsSection(t.play)}

${skySection(t.play)}

${houseSection(t.play)}

${tomeSection(t.play)}

${namingSection(t.play)}

<section class="night" aria-labelledby="night">
  <div class="night-in">
    <div class="text">
      <h2 id="night">${esc(t.nightTitle)}</h2>
      <p>${esc(t.nightText)}</p>
    </div>
    <p class="clock" aria-hidden="true"><span class="hh">20</span><span class="sep">:</span><span class="mm">50</span></p>
    <div class="nwin" aria-hidden="true">
      <div class="nchrome"><span class="mark">${LOGO}<b>nonpaper</b></span><span class="chip"><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>${esc(t.nightChip)}</span></div>
      <div class="nbody">
        <ul class="nbinder">${s.cards.map(([title], i) => `<li${i === 0 ? ' class="on"' : ""}>${esc(title)}</li>`).join("")}</ul>
        <div class="nsheet">
          <p class="nt">${esc(s.scene)}</p>
          ${s.paras.slice(0, 2).map((p) => `<p>${bookPara(p, s.fixes)}</p>`).join("\n          ")}
        </div>
      </div>
    </div>
  </div>
</section>

<section class="band files-band" aria-labelledby="files">
  <div class="row files">
    <div class="text">
      <h2 id="files">${esc(t.filesTitle)}</h2>
      <p>${esc(t.filesText)}</p>
    </div>
    <pre aria-label="${esc(t.filesTitle)}">${tree}</pre>
  </div>
</section>

<section class="bring" aria-labelledby="from">
  <div class="bring-head">
    <h2 id="from">${esc(t.from.title)}</h2>
    <p>${esc(t.from.text)}</p>
  </div>
  <dl>
    ${t.from.items.map(([ext, what]) => `<div><dt>${ext.split(" ").map((e) => `<span>${esc(e)}</span>`).join(" ")}</dt><dd>${esc(what)}</dd></div>`).join("\n    ")}
  </dl>
  <p class="bring-note">${esc(t.from.note)}</p>
</section>

<section class="band index-band" aria-labelledby="index">
  <div class="index">
    <h2 id="index">${esc(t.index.title)}</h2>
    <div class="index-cols">
      ${t.index.groups.map(([name, items]) => `<div><h3>${esc(name)}</h3><ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("\n      ")}
    </div>
    <p><a class="link" href="${t.guideHref}">${esc(t.index.link)}</a></p>
  </div>
</section>

<section class="facts" aria-labelledby="facts">
  <div class="deco" aria-hidden="true">
    <div class="dsheet d1"><span class="wmark">${LOGO}</span></div><div class="dsheet d2"></div><div class="dsheet d3"></div>
  </div>
  <h2 id="facts">${esc(t.factsTitle)}</h2>
  <dl>
    ${t.facts.map(([k, v, ic]) => `<div><dt>${icon(ic)}${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("\n    ")}
  </dl>
</section>

<section class="band final-band" aria-labelledby="final">
  <div class="deco" aria-hidden="true"><span class="wmark">${LOGO}</span></div>
  <div class="final">
    <div class="final-text">
      <h2 id="final">${esc(t.finalTitle)}</h2>
      <p class="final-lede">${esc(t.finalText)}</p>
      <p class="ctas"><a class="btn light" href="${app}">${esc(t.ctaTry)}</a><a class="link" href="${REPO}">${esc(t.ctaCode)}</a></p>
      <p class="status"><b>${esc(t.statusTitle)}.</b> ${esc(t.statusText)} <a href="${REPO}/blob/main/CONTRIBUTING.md">${esc(t.contribute)}</a></p>
    </div>
    <div class="sample" aria-hidden="true">
      <div class="sheet3d">
        <div class="psheet">
          <p class="phead"><span>${LOGO}${esc(t.sample.title)}</span><span>${esc(s.chapter)}</span></p>
          <p class="ptitle">${esc(s.scene)}</p>
          <p class="pmeta">${esc(s.sceneMeta)}</p>
          ${s.paras.map((p) => `<p>${markedPara(p, s.fixes)}</p>`).join("\n          ")}
          <p class="pfoot"><span>${esc(t.sample.kind)}</span><span>1</span></p>
        </div>
      </div>
    </div>
  </div>
  <ul class="contents" aria-label="${esc(t.sample.kind)}">${t.sample.items.map(([n, label, art], i) => `<li style="--n:${i}"><svg viewBox="0 0 120 72" aria-hidden="true">${ARTS[art]}</svg><b>${n}</b><span>${esc(label)}</span></li>`).join("")}</ul>
</section>
</main>

<footer class="foot">
  <p><span class="flogo">${LOGO}Nonpaper</span><span>${esc(t.footer)} <a href="${t.guideHref}">${esc(t.navGuide)}</a> <a href="${t.privacyHref}">${esc(t.navPrivacy)}</a> <a href="${t.termsHref}">${esc(t.navTerms)}</a> <a href="${REPO}">GitHub</a></span></p>
</footer>
</body>
</html>
`;
}

function researchShowcase(t) {
  const s = t.researchShowcase;
  const items = (list) => list.map(([title, text, ic]) => `
      <li>${icon(ic)}<div><h3>${esc(title)}</h3><p>${esc(text)}</p></div></li>`).join("");
  return `<section class="research-band" aria-labelledby="research-tools">
  <div class="wrap research-showcase">
    <div class="research-feature">
      <div class="research-copy">
        <h2 id="research-tools">${esc(s.title)}</h2>
        <p>${esc(s.text)}</p>
        <ul class="research-media">${items(s.media)}</ul>
      </div>
      <figure class="research-photo">
        <img src="${t.root}img/trieste-research.webp" width="1200" height="800" loading="lazy" decoding="async" alt="${esc(s.photoAlt)}">
        <figcaption>${esc(s.photoCaption)}</figcaption>
      </figure>
    </div>
    <ul class="research-more">${items(s.tools)}</ul>
    <p><a class="link" href="${t.guideHref}#${s.guideAnchor}">${esc(s.guide)}</a></p>
  </div>
</section>`;
}


/** A page from Markdown (the guide, privacy, terms), with a table of contents made from its sections.
 *  Every such page sits one folder down: /guide/, /it/guida/, /privacy/, /it/privacy/… */
/** A row of choices, as the app's segmented controls. `items`: [value, label, data attributes]. */
const choices = (label, items) =>
  `<div class="pick" role="radiogroup" aria-label="${esc(label)}">${items.map(([v, n, data = ""], i) => `<button type="button" role="radio" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-value="${esc(v)}" ${data}>${esc(n)}</button>`).join("")}</div>`;
const json = (o) => esc(JSON.stringify(o)).replaceAll('"', "&quot;");

/** The sky of a date: the widest of the things to try (site/play.ts makes them work). */
const skySection = ({ sky }) => `<section class="sky" aria-labelledby="sky" data-words="${json(sky.words)}">
  <svg class="sky-stars" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMin slice" fill="#fff" aria-hidden="true"></svg>
  <div class="sky-sun" aria-hidden="true"><i></i></div>
  <svg class="sky-moon" viewBox="-110 -110 220 220" aria-hidden="true"><circle r="100" class="sky-dark"/><path class="sky-lit" d=""/></svg>
  <svg class="sky-land" viewBox="0 0 1440 152" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><path d="M0 152V150L120 138 260 146 420 122 560 134 700 128 820 142 960 146H1080L1086 60H1080V50H1088V34L1099 24 1110 34V50H1118V60H1112L1118 146H1200L1440 152H0Z"/></svg>
  <div class="sky-in">
    <div class="sky-head">
      <h2 id="sky">${esc(sky.title)}</h2>
      <p>${esc(sky.text)}</p>
    </div>
    <div class="sky-now">
      <p class="sky-time">06:24</p>
      <p aria-live="polite"><span class="sky-sun-text"></span> <span class="sky-moon-text"></span></p>
    </div>
    <div class="sky-controls">
      ${choices(sky.place, sky.places.map(([n, date, hour, lat, lng, zone]) => [n, n, `data-date="${date}" data-hour="${hour}" data-lat="${lat}" data-lng="${lng}" data-zone="${zone}"`]))}
      <label class="sky-date"><span>${esc(sky.date)}</span><input type="date" value="${sky.places[0][1]}" min="1800-01-01" max="2100-12-31"></label>
      <label class="sky-hour"><span>${esc(sky.hour)}</span><input type="range" min="0" max="23.98" step="0.05" value="${sky.places[0][2]}"></label>
    </div>
  </div>
</section>`;

const formsSection = ({ forms }) => `<section class="forms" aria-labelledby="forms">
  <div class="forms-head">
    <h2 id="forms">${esc(forms.title)}</h2>
    <p>${esc(forms.text)}</p>
    ${choices(forms.label, forms.names.map((n, i) => [String(i), n]))}
  </div>
  <div class="forms-desk">
    ${forms.pages.map((lines, i) => `<div class="form-page" data-form="${i}"${i ? " hidden" : ""}>${lines.map(([cls, k, html]) => `<p class="${cls.split(" ").map((c) => `f-${c}`).join(" ")}" data-k="${k}">${html}</p>`).join("")}</div>`).join("\n    ")}
  </div>
</section>`;

const houseSection = ({ house }) => `<section class="house-band"><div class="house" aria-labelledby="house" role="group" data-words="${json(house.words)}" data-style="${json(house.style)}">
  <div class="house-head">
    <h2 id="house">${esc(house.title)}</h2>
    <p>${esc(house.text)}</p>
  </div>
  <div class="house-sheet">
    <div class="house-text"><div class="house-back" aria-hidden="true"></div><textarea aria-label="${esc(house.area)}" spellcheck="false" rows="1">${esc(house.sample)}</textarea></div>
    <div class="house-bar">
      ${choices(house.quotes, [...new Set([house.style.quotes, "«»", "“”", '""'])].map((q) => [q.replaceAll('"', "&quot;"), `${q[0]} ${q[1]}`]).map(([v, n]) => [v.replaceAll("&quot;", '"'), n]))}
      <p class="house-count" aria-live="polite"></p>
      <button type="button" class="btn small house-all">${esc(house.words.all)}</button>
    </div>
  </div>
  <ul class="house-list"></ul>
</div></section>`;

const tomeSection = ({ tome }) => `<section class="tome" aria-labelledby="tome" data-paper="cream">
  <div class="tome-stage" aria-hidden="true">
    <div class="tome-book">
      <div class="tome-front"><b data-title>${esc(tome.sample)}</b>${LOGO}</div>
      <div class="tome-spine"><span data-title>${esc(tome.sample)}</span></div>
      <div class="tome-top"></div>
    </div>
  </div>
  <div class="tome-text">
    <h2 id="tome">${esc(tome.title)}</h2>
    <p>${esc(tome.text)}</p>
    <label class="tome-name"><span>${esc(tome.name)}</span><input type="text" maxlength="40" placeholder="${esc(tome.sample)}" autocomplete="off"></label>
    <label class="tome-range"><span>${esc(tome.pages)} <output class="tome-pages">320</output></span><input type="range" min="40" max="820" step="2" value="320"></label>
    <div class="tome-foot">
      ${choices(tome.paper, [["cream", tome.papers[0]], ["white", tome.papers[1]]])}
      <p><span>${esc(tome.spine)}</span> <b class="tome-mm"></b></p>
    </div>
    <p class="tome-note">${esc(tome.note)}</p>
  </div>
</section>`;

const namingSection = ({ naming }) => `<section class="naming" aria-labelledby="naming">
  <div class="naming-head">
    <h2 id="naming">${esc(naming.title)}</h2>
    <p>${esc(naming.text)}</p>
  </div>
  <p class="naming-name" aria-live="polite">${esc(naming.start)}</p>
  <div class="naming-bar">
    ${choices(naming.from, naming.origins)}
    ${choices(naming.when, naming.periods)}
    <button type="button" class="btn naming-next">${esc(naming.next)}</button>
  </div>
</section>`;

function guidePage(t, md, path, otherPath, other = t.guideOther, description = t.guideDescription) {
  const slug = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const toc = [];
  const body = marked.parse(md).replace(/<h2>(.*?)<\/h2>/g, (_, h) => {
    const id = slug(h);
    toc.push([id, h]);
    return `<h2 id="${id}">${h}</h2>`;
  });
  const r = t.guideRoot;
  const title = md.match(/^# (.*)$/m)[1];
  return `<!DOCTYPE html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#ffffff">
${seo(t, path, otherPath, title, description)}
<link rel="icon" type="image/svg+xml" href="${r}favicon.svg">
<link rel="preload" href="${r}fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r}site.css">
<script src="${r}guide.js" defer></script>
</head>
<body class="guide-page">
<header class="bar">
  <a class="brand" href="${t.guideHome}">${LOGO}Nonpaper</a>
  <nav>
    <a href="${t.guideHome}">${esc(t.navHome)}</a>
    <a href="${REPO}">${esc(t.navCode)}</a>
    <a href="${other}" hreflang="${t.otherLang}" lang="${t.otherLang}">${esc(t.otherLangLabel)}</a>
    <a class="btn small" href="${r}app/?lang=${t.lang}">${esc(t.navTry)}</a>
  </nav>
</header>
<div class="guide">
  <nav class="guide-toc" aria-label="${esc(t.guideToc)}">
    <p>${esc(t.guideToc)}</p>
    <ol>${toc.map(([id, h]) => `<li><a href="#${id}">${h}</a></li>`).join("")}</ol>
  </nav>
  <main class="guide-body">${body}</main>
</div>
<footer class="foot">
  <p><span class="flogo">${LOGO}Nonpaper</span><span>${esc(t.footer)} <a href="${t.guideHome}${t.privacyHref}">${esc(t.navPrivacy)}</a> <a href="${t.guideHome}${t.termsHref}">${esc(t.navTerms)}</a> <a href="${REPO}">GitHub</a></span></p>
</footer>
</body>
</html>
`;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "it"), { recursive: true });
for (const lang of ["en", "it"]) {
  const t = JSON.parse(readFileSync(join(here, "strings", `${lang}.json`), "utf8"));
  await loadIcons([...t.facts, ...t.researchShowcase.media, ...t.researchShowcase.tools].map((f) => f[2]));
  writeFileSync(join(out, lang === "en" ? "index.html" : "it/index.html"), page(t));
  const dir = join(out, lang === "en" ? "guide" : "it/guida");
  mkdirSync(dir, { recursive: true });
  const [guide, otherGuide] = lang === "en" ? ["guide/", "it/guida/"] : ["it/guida/", "guide/"];
  writeFileSync(join(dir, "index.html"), guidePage(t, readFileSync(join(here, "guide", `${lang}.md`), "utf8"), guide, otherGuide));
  // Privacy and terms (Google's sign-in links to them): /privacy/ and /it/privacy/, /terms/ and /it/terms/.
  for (const doc of ["privacy", "terms"]) {
    const d = join(out, lang === "en" ? doc : `it/${doc}`);
    mkdirSync(d, { recursive: true });
    const md = readFileSync(join(here, "legal", `${doc}.${lang}.md`), "utf8");
    const other = lang === "en" ? `../it/${doc}/` : `../../${doc}/`;
    const [path, otherPath] = lang === "en" ? [`${doc}/`, `it/${doc}/`] : [`it/${doc}/`, `${doc}/`];
    writeFileSync(join(d, "index.html"), guidePage(t, md, path, otherPath, other, md.split("\n").find((l) => l && !l.startsWith("#"))));
  }
}
mkdirSync(join(out, "img"));
for (const name of ["en-proof.jpg", "it-proof.jpg", "trieste-research.webp"]) {
  cpSync(join(here, "img", name), join(out, "img", name));
}
cpSync(join(here, "site.css"), join(out, "site.css"));
cpSync(join(here, "site.js"), join(out, "site.js"));
cpSync(join(here, "guide.js"), join(out, "guide.js"));
// The things to try on the home page run the app's own code: one small file, no framework.
await build({ root: here, configFile: false, publicDir: false, logLevel: "warn", build: { outDir: out, emptyOutDir: false, lib: { entry: join(here, "play.ts"), name: "play", formats: ["iife"], fileName: () => "play.js" } } });
cpSync(join(root, "public/favicon.svg"), join(out, "favicon.svg"));
mkdirSync(join(out, "fonts"));
const fs = join(root, "node_modules/@fontsource-variable");
cpSync(join(fs, "instrument-sans/files/instrument-sans-latin-wght-normal.woff2"), join(out, "fonts/instrument-sans.woff2"));
const ff = join(root, "node_modules/@fontsource");
cpSync(join(ff, "ia-writer-quattro/files/ia-writer-quattro-latin-400-normal.woff2"), join(out, "fonts/quattro.woff2"));
cpSync(join(ff, "ia-writer-quattro/files/ia-writer-quattro-latin-700-normal.woff2"), join(out, "fonts/quattro-bold.woff2"));
cpSync(join(ff, "courier-prime/files/courier-prime-latin-400-normal.woff2"), join(out, "fonts/courier-prime.woff2"));
cpSync(join(fs, "literata/files/literata-latin-opsz-normal.woff2"), join(out, "fonts/literata.woff2"));
cpSync(join(fs, "eb-garamond/files/eb-garamond-latin-wght-normal.woff2"), join(out, "fonts/garamond.woff2"));
// GitHub Pages: serve files as they are (no Jekyll).
writeFileSync(join(out, ".nojekyll"), "");
if (existsSync(join(root, "dist/index.html"))) {
  cpSync(join(root, "dist"), join(out, "app"), { recursive: true });
  // The app is a JavaScript page with no text of its own: search engines should send people to the site and the guide.
  const app = join(out, "app/index.html");
  writeFileSync(app, readFileSync(app, "utf8").replace("</title>", `</title>\n    <meta name="robots" content="noindex">`));
}
// sitemap.xml with each page's language alternates (submit it in Google Search Console: ${SITE}sitemap.xml).
const today = new Date().toISOString().slice(0, 10);
writeFileSync(
  join(out, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages
  .map(
    ([p, o, l]) => `  <url>
    <loc>${SITE}${p}</loc>
    <lastmod>${today}</lastmod>
    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${p}"/>
    <xhtml:link rel="alternate" hreflang="${l === "en" ? "it" : "en"}" href="${SITE}${o}"/>
  </url>`,
  )
  .join("\n")}
</urlset>
`,
);
console.log(`Site built in ${out}`);
