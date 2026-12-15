/**
 * The five things to try on the home page. They run the app's own code (the moon, the sun, the house style,
 * the spine, the names), so the page never promises what the app does not do. Built by site/build.mjs.
 */
import { moonPhase, sunTimes } from "../src/sky/astro";
import { checkHouse, type HouseStyle } from "../src/text/houseStyle";
import { spineWidth, type PaperStock } from "../src/cover/spec";
import { makeNames, type Origin, type Period } from "../src/tools/names";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lang = document.documentElement.lang === "it" ? "it" : "en";
const $ = <T extends Element = HTMLElement>(s: string, of: ParentNode = document) => of.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, of: ParentNode = document) => [...of.querySelectorAll<T>(s)];
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

/** A row of radios: one Tab stop, arrows move and choose. */
function radios(box: HTMLElement, onPick: (value: string) => void) {
  const all = $$<HTMLButtonElement>("[role=radio]", box);
  const pick = (b: HTMLButtonElement) => {
    for (const x of all) {
      x.setAttribute("aria-checked", String(x === b));
      x.tabIndex = x === b ? 0 : -1;
    }
    onPick(b.dataset.value!);
  };
  for (const b of all) b.addEventListener("click", () => pick(b));
  box.addEventListener("keydown", (e) => {
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (i < 0 || !by) return;
    e.preventDefault();
    const to = all[(i + by + all.length) % all.length];
    to.focus();
    pick(to);
  });
}

// ---------- The sky of a date ----------
{
  const sky = $(".sky");
  const words = JSON.parse(sky.dataset.words!) as Record<string, string>;
  const date = $<HTMLInputElement>("input[type=date]", sky);
  const hour = $<HTMLInputElement>("input[type=range]", sky);
  let place = $$<HTMLButtonElement>("[role=radio]", sky)[0].dataset;

  // Colours of the sky by the hours from the nearest sunrise or sunset: top, middle, horizon.
  const stops: [number, number[][]][] = [
    [-2, [[8, 11, 24], [14, 20, 40], [24, 32, 56]]],
    [-1, [[17, 24, 52], [42, 48, 88], [104, 78, 102]]],
    [-0.2, [[32, 47, 88], [112, 88, 122], [226, 138, 96]]],
    [0.5, [[40, 78, 124], [122, 134, 158], [242, 186, 132]]],
    [2, [[34, 88, 138], [76, 136, 178], [170, 204, 216]]],
  ];
  const mix = (h: number) => {
    const i = Math.max(1, stops.findIndex(([at]) => at >= h));
    const [a, b] = h >= 2 ? [stops[4], stops[4]] : [stops[i - 1], stops[i]];
    const k = a === b ? 0 : Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])));
    return a[1].map((c, n) => `rgb(${c.map((v, j) => Math.round(v + (b[1][n][j] - v) * k)).join(" ")})`);
  };
  /** The lit part of the disc, as seen from the northern hemisphere. */
  const lit = (p: number, r = 100) => {
    const rx = Math.abs(Math.cos(2 * Math.PI * p)) * r;
    const waxing = p < 0.5;
    const gibbous = p > 0.25 && p < 0.75;
    return `M0 ${-r}A${r} ${r} 0 0 ${waxing ? 1 : 0} 0 ${r}A${rx} ${r} 0 0 ${waxing === gibbous ? 1 : 0} 0 ${-r}Z`;
  };
  const clock = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60 + 0.001)).padStart(2, "0")}`;
  const local = (d: Date) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: place.zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
    const n = (t: string) => Number(p.find((x) => x.type === t)!.value);
    return n("hour") + n("minute") / 60;
  };

  const draw = () => {
    const h = Number(hour.value);
    if (!date.value) return;
    const noon = new Date(`${date.value}T12:00:00Z`);
    if (Number.isNaN(noon.getTime())) return;
    const sun = sunTimes(noon, Number(place.lat), Number(place.lng));
    const moon = moonPhase(new Date(noon.getTime() + (h - 12) * 3_600_000));
    const up = local(sun.sunrise!);
    const down = local(sun.sunset!);
    const light = Math.min(h - up, down - h);
    const [top, middle, low] = mix(light);
    sky.style.setProperty("--top", top);
    sky.style.setProperty("--middle", middle);
    sky.style.setProperty("--low", low);
    sky.style.setProperty("--stars", String(Math.min(1, Math.max(0, (-light - 0.6) / 1.2))));
    sky.style.setProperty("--night", String(Math.min(1, Math.max(0, (0.6 - light) / 1.4))));
    const day = (h - up) / (down - up);
    sky.style.setProperty("--sun-x", `${8 + day * 84}%`);
    sky.style.setProperty("--sun-y", `${Math.sin(Math.PI * day) * 62 * (light < 0 ? 4 : 1)}%`);
    $(".sky-lit", sky).setAttribute("d", lit(moon.phase));
    $(".sky-time", sky).textContent = clock(h);
    hour.setAttribute("aria-valuetext", clock(h));
    const sunWords = h < up ? "before" : h < down ? "day" : "after";
    $(".sky-sun-text", sky).textContent = fill(words[sunWords], { up: clock(up), down: clock(down) });
    $(".sky-moon-text", sky).textContent = fill(words.moon, { name: words[moon.name], lit: String(Math.round(moon.illumination * 100)) });
  };
  let glide = 0;
  const goTo = (h: number) => {
    cancelAnimationFrame(glide);
    const from = Number(hour.value);
    const start = performance.now();
    const step = (now: number) => {
      const k = reduce ? 1 : Math.min(1, (now - start) / 1100);
      hour.value = String(from + (h - from) * (1 - (1 - k) ** 3));
      draw();
      if (k < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  };
  radios($("[role=radiogroup]", sky), () => {
    place = $<HTMLButtonElement>("[aria-checked=true]", sky).dataset;
    date.value = place.date!;
    goTo(Number(place.hour));
  });
  date.addEventListener("input", draw);
  hour.addEventListener("input", () => {
    cancelAnimationFrame(glide);
    draw();
  });
  // Stars: always the same ones, with no picture to download.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  $(".sky-stars", sky).innerHTML = Array.from({ length: 130 }, () => `<circle cx="${(rnd() * 1440).toFixed(0)}" cy="${(rnd() ** 1.4 * 620).toFixed(0)}" r="${(0.5 + rnd() ** 3 * 1.5).toFixed(2)}" opacity="${(0.3 + rnd() * 0.7).toFixed(2)}"/>`).join("");
  draw();
}

// ---------- One scene, five kinds of page ----------
{
  const box = $(".forms");
  const pages = $$(".form-page", box);
  radios($("[role=radiogroup]", box), (value) => {
    const old = pages.find((p) => !p.hidden)!;
    const next = pages.find((p) => p.dataset.form === value)!;
    if (old === next) return;
    const was = new Map($$("[data-k]", old).map((el) => [el.dataset.k, el.getBoundingClientRect()]));
    old.hidden = true;
    next.hidden = false;
    if (reduce) return;
    // Each line travels from where the last format had it.
    for (const el of $$("[data-k]", next)) {
      const a = was.get(el.dataset.k);
      const b = el.getBoundingClientRect();
      el.animate(
        a ? [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)`, opacity: 0.35 }, { transform: "none", opacity: 1 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }],
        { duration: 620, easing: "cubic-bezier(0.2, 0.7, 0.1, 1)" },
      );
    }
  });
}

// ---------- The house style, at work on what the visitor types ----------
{
  const box = $(".house");
  const area = $<HTMLTextAreaElement>("textarea", box);
  const back = $(".house-back", box);
  const list = $(".house-list", box);
  const count = $(".house-count", box);
  const all = $<HTMLButtonElement>(".house-all", box);
  const words = JSON.parse(box.dataset.words!) as Record<string, string>;
  const first = area.value;
  const style = { ...(JSON.parse(box.dataset.style!) as HouseStyle), accents: lang === "it", euphonicD: lang === "it" };

  const apply = (which?: number) => {
    let text = area.value;
    const found = checkHouse(text, style);
    for (const [i, f] of [...found.entries()].reverse()) if (f.replacement !== undefined && (which === undefined || which === i)) text = text.slice(0, f.start) + f.replacement + text.slice(f.end);
    area.value = text;
    draw();
  };
  const draw = () => {
    const text = area.value;
    const found = checkHouse(text, style);
    back.replaceChildren();
    list.replaceChildren();
    let at = 0;
    found.forEach((f, i) => {
      const mark = document.createElement("mark");
      mark.textContent = text.slice(f.start, f.end);
      back.append(text.slice(at, f.start), mark);
      at = f.end;
      if (i > 5) return;
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.disabled = f.replacement === undefined;
      const del = document.createElement("del");
      del.textContent = text.slice(f.start, f.end).replace(/ {2,}/g, (s) => "␣".repeat(s.length));
      const ins = document.createElement("ins");
      ins.textContent = f.replacement === " " ? "␣" : (f.replacement ?? words.avoid);
      const why = document.createElement("span");
      why.textContent = f.note ?? words[f.reason];
      b.append(del, ins, why);
      b.addEventListener("click", () => apply(i));
      li.append(b);
      list.append(li);
    });
    back.append(text.slice(at) + "\n");
    const n = found.length;
    count.textContent = n === 0 ? words.none : n === 1 ? words.one : fill(words.many, { n: String(n) });
    all.textContent = n ? words.all : words.again;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  };
  radios($("[role=radiogroup]", box), (q) => {
    style.quotes = q as HouseStyle["quotes"];
    draw();
  });
  area.addEventListener("input", draw);
  all.addEventListener("click", () => {
    if (checkHouse(area.value, style).some((f) => f.replacement !== undefined)) return apply();
    area.value = first;
    draw();
  });
  new ResizeObserver(draw).observe(box);
  document.fonts.ready.then(draw);
}

// ---------- The book gets thicker ----------
{
  const box = $(".tome");
  const pages = $<HTMLInputElement>("input[type=range]", box);
  const title = $<HTMLInputElement>("input[type=text]", box);
  const mm = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  let paper: PaperStock = "cream";
  const draw = () => {
    const n = Number(pages.value);
    const w = spineWidth("kdp", n, paper);
    box.style.setProperty("--spine", w.toFixed(2));
    $(".tome-mm", box).textContent = `${mm.format(w)} mm`;
    $(".tome-pages", box).textContent = String(n);
    const name = title.value.trim() || title.placeholder;
    for (const el of $$("[data-title]", box)) el.textContent = name;
    // Below 79 pages KDP prints nothing on the spine.
    $(".tome-spine", box).classList.toggle("bare", n < 79);
  };
  pages.addEventListener("input", draw);
  title.addEventListener("input", draw);
  radios($("[role=radiogroup]", box), (p) => {
    paper = p as PaperStock;
    box.dataset.paper = p;
    draw();
  });
  draw();
}

// ---------- A name for a character ----------
{
  const box = $(".naming");
  const out = $(".naming-name", box);
  let origin: Origin = lang;
  let period: Period = "old";
  let last: string[] = [];
  const next = () => {
    const [name] = makeNames({ origin, period }, 1, last);
    last = [...last.slice(-20), name];
    out.textContent = name;
    if (!reduce) out.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 -5% 0 0)" }], { duration: 520, easing: "cubic-bezier(0.2, 0.7, 0.1, 1)" });
  };
  const [from, when] = $$("[role=radiogroup]", box);
  radios(from, (v) => {
    origin = v as Origin;
    next();
  });
  radios(when, (v) => {
    period = v as Period;
    next();
  });
  $(".naming-next", box).addEventListener("click", next);
}
