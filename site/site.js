// Download: once GitHub confirms a release with files, a button for the visitor's system leads,
// "Try it in the browser" steps back to a secondary button, and the other systems follow as links.
// Without a release nothing changes, so no link leads nowhere.
(() => {
  const row = document.querySelector(".hero .ctas[data-repo]");
  if (!row) return;
  const hero = row.parentElement;
  const btn = row.querySelector(".dl-main");
  const others = hero.querySelector(".dl-links");
  const help = hero.querySelector(".dl-help");
  // Apple Silicon or Intel: Chrome, Edge and Arc can tell; Safari can't, and most Macs sold since 2020 are Apple Silicon.
  const arch = navigator.userAgentData?.getHighEntropyValues?.(["architecture"]).then((v) => v.architecture).catch(() => "") ?? Promise.resolve("");
  Promise.all([fetch(`https://api.github.com/repos/${row.dataset.repo}/releases/latest`).then((r) => (r.ok ? r.json() : null)), arch])
    .then(([rel, cpu]) => {
      if (!rel?.assets?.length) return;
      const links = [...others.querySelectorAll("a[data-asset]")];
      for (const a of links) {
        const file = rel.assets.find((f) => f.name.endsWith(a.dataset.asset));
        if (file) a.href = file.browser_download_url;
        else a.remove();
      }
      const ua = navigator.userAgent;
      const os = /Mac/.test(ua) && !/iPhone|iPad/.test(ua) && navigator.maxTouchPoints < 2 ? "mac" : /Windows/.test(ua) ? "windows" : /Linux/.test(ua) && !/Android/.test(ua) ? "linux" : "";
      const want = { mac: cpu === "x86" ? "_x64.dmg" : "_aarch64.dmg", windows: "-setup.exe", linux: ".AppImage" }[os];
      const mine = links.find((a) => a.isConnected && a.dataset.asset === want);
      const ver = others.querySelector(".dl-version");
      ver.textContent = ver.dataset.text.replace("{v}", rel.tag_name.replace(/^v/, ""));
      if (mine) {
        btn.href = mine.href;
        btn.textContent = btn.dataset[`label${os[0].toUpperCase()}${os.slice(1)}`];
        btn.hidden = false;
        mine.remove();
        // The .deb is for Linux users who already have the AppImage button: keep it; on other systems one Linux link is enough.
        row.querySelector(".try").classList.add("ghost");
        help.querySelector("span").textContent = help.dataset[os];
        help.hidden = false;
      } else {
        const also = others.querySelector(".dl-also");
        also.textContent = also.dataset.none;
      }
      if (os !== "linux") others.querySelector('[data-asset=".deb"]')?.remove();
      const left = [...others.querySelectorAll("a[data-asset]")];
      left.forEach((a, i) => a.insertAdjacentText("afterend", i === left.length - 1 ? "." : i === left.length - 2 ? (document.documentElement.lang === "it" ? " e" : " and") : ","));
      others.hidden = false;
    })
    .catch(() => {});
})();

// Nonpaper website: the scroll story and the night clock.
// The stage is one app window drawn at 820×560. Each step shows one layer; elements that share
// a data-k key morph from where they were in the old layer to where they are in the new one.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const win = document.querySelector(".win");
  if (!win) return;
  const box = win.parentElement;
  const layers = [...win.querySelectorAll(".layer")];
  const tabs = [...win.querySelectorAll(".tabs button")];
  const story = document.querySelector(".story");
  const tl = win.querySelector(".tl");
  let tlTimer = 0;
    let scale = 1;
  let current = 0;
  let morphs = [];

  // Fit the window to its column.
  new ResizeObserver(([e]) => {
    scale = e.contentRect.width / 820;
    win.style.setProperty("--s", scale);
  }).observe(box);

  // The first sentence types itself on the blank sheet.
  const ty = win.querySelector(".ty");
  const sentence = ty.textContent;
  if (!reduce) {
    ty.textContent = "";
    let i = 0;
    const type = () => {
      if (i > sentence.length) return;
      ty.textContent = sentence.slice(0, i++);
      const ch = sentence[i - 2];
      setTimeout(type, ch === "," ? 260 : 38 + Math.random() * 60);
    };
    setTimeout(type, 500);
  }

  // ---------- Step 1: proofreading marks, then the writer decides ----------
  const proofLayer = layers[1];
  const fixes = [...proofLayer.querySelectorAll(".fix")];
  const cards = [...proofLayer.querySelectorAll(".pcard")];
  const cursor = proofLayer.querySelector(".cursor");
  let run = 0;
  let cursorAt = { x: 560, y: 470 };

  function decide(i) {
    const d = fixes[i].dataset.decision === "accept" ? "accepted" : "left";
    fixes[i].classList.add(d);
    cards[i].classList.add(d);
  }
  function at(el) {
    const a = el.getBoundingClientRect();
    const w = proofLayer.getBoundingClientRect();
    return { x: (a.left - w.left + a.width * 0.55) / scale, y: (a.top - w.top + a.height * 0.6) / scale };
  }
  async function proofread() {
    const me = ++run;
    fixes.forEach((f) => f.classList.remove("marked", "accepted", "left"));
    cards.forEach((c) => c.classList.remove("accepted", "left"));
    if (reduce) {
      fixes.forEach((f, i) => decide(i));
      return;
    }
    cursor.style.opacity = "0";
    await wait(650);
    if (me !== run) return;
    fixes.forEach((f) => f.classList.add("marked"));
    await wait(700);
    for (let i = 0; i < fixes.length; i++) {
      if (me !== run) return;
      const btn = cards[i].querySelector(".b.go");
      const to = at(btn);
      cursor.style.opacity = "1";
      await cursor.animate(
        [{ transform: `translate(${cursorAt.x}px, ${cursorAt.y}px)` }, { transform: `translate(${to.x}px, ${to.y}px)` }],
        { duration: 650, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" },
      ).finished.catch(() => {});
      cursorAt = to;
      if (me !== run) return;
      btn.classList.add("press");
      await wait(140);
      btn.classList.remove("press");
      decide(i);
      await wait(420);
    }
    if (me !== run) return;
    cursor.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" });
  }

  // ---------- Switching steps ----------
  function show(n) {
    if (n === current) return;
    const old = layers[current];
    const neu = layers[n];
    morphs.forEach((a) => a.cancel());
    morphs = [];

    // Measure both layers before anything moves.
    const pairs = [];
    if (!reduce) {
      for (const el of neu.querySelectorAll("[data-k]")) {
        const from = old.querySelector(`[data-k="${el.dataset.k}"]`);
        if (from) pairs.push([from, el, from.getBoundingClientRect(), el.getBoundingClientRect()]);
      }
    }

    win.dataset.step = String(n);
    old.classList.remove("on", "play");
    neu.classList.add("on");
    neu.classList.remove("play");
    void neu.offsetWidth;
    neu.classList.add("play");
    current = n;

    if (n === 1) proofread();
    else run++;

    story.dataset.step = String(n);

    // The timeline shows the story order, then the chronology, and back.
    clearTimeout(tlTimer);
    tl.classList.remove("chrono");
    if (layers[n].classList.contains("ltl") && !reduce) {
      const flip = (delay) => {
        tlTimer = setTimeout(() => { tl.classList.toggle("chrono"); flip(3200); }, delay);
      };
      flip(2600);
    }

    if (reduce) return;
    const opts = { duration: 780, easing: "cubic-bezier(.2,.75,.1,1)" };
    morphs.push(
      old.animate([{ opacity: 1, visibility: "visible" }, { opacity: 0, visibility: "visible" }], { duration: 380, easing: "ease-out" }),
      neu.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" }),
    );
    for (const [from, to, a, b] of pairs) {
      if (!a.width || !b.width || !a.height || !b.height) continue;
      const dx = (a.left - b.left) / scale;
      const dy = (a.top - b.top) / scale;
      const sx = a.width / b.width;
      const sy = a.height / b.height;
      morphs.push(
        to.animate(
          [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.2 }, { transform: "none", opacity: 1 }],
          opts,
        ),
        from.animate(
          [{ transform: "none", opacity: 1 }, { transform: `translate(${-dx}px, ${-dy}px) scale(${1 / sx}, ${1 / sy})`, opacity: 0 }],
          { ...opts, duration: 520 },
        ),
      );
    }
  }

  // ---------- The step whose block crosses the reading line is the one on stage ----------
  const steps = [...document.querySelectorAll(".step")];
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const n = Number(e.target.dataset.step);
        steps.forEach((s) => s.classList.toggle("active", s === e.target));
        tabs.forEach((t, i) => t.setAttribute("aria-pressed", String(i + 1 === n)));
        show(n);
      }
    },
    // On small screens the window sits on top, so the reading line is lower.
    { rootMargin: matchMedia("(max-width: 900px)").matches ? "-62% 0px -36% 0px" : "-48% 0px -48% 0px" },
  );
  steps.forEach((s) => io.observe(s));

  // The view buttons in the window jump to their step.
  for (const t of tabs) {
    t.addEventListener("click", () => {
      document.getElementById(`step-${t.dataset.go}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    });
  }

  // ---------- Four papers: the same page in each look, in turn, until the reader picks one ----------
  const looks = document.querySelector(".looks");
  if (looks) {
    const btns = [...looks.querySelectorAll(".seg button")];
    const sheet = looks.querySelector(".lsheet");
    let auto = !reduce;
    let timer = 0;
    // The look being shown or about to be: set at once, so a click during the fade is never lost.
    let current = Number(looks.dataset.look);
    let fade = 0;
    const pick = (i) => {
      if (i === current) return;
      current = i;
      btns.forEach((b, k) => {
        b.setAttribute("aria-checked", String(k === i));
        b.tabIndex = k === i ? 0 : -1; // one Tab stop for the whole group, as with native radios
      });
      sheet.classList.remove("swap");
      void sheet.offsetWidth;
      sheet.classList.add("swap");
      clearTimeout(fade);
      fade = setTimeout(() => { looks.dataset.look = String(i); }, reduce ? 0 : 180);
    };
    btns.forEach((b, i) => b.addEventListener("click", () => { auto = false; clearInterval(timer); pick(i); }));
    looks.querySelector(".seg").addEventListener("keydown", (e) => {
      const i = btns.indexOf(document.activeElement);
      if (i < 0 || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const j = (i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length;
      btns[j].focus();
      btns[j].click();
    });
    new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (e.isIntersecting && auto) timer = setInterval(() => pick((current + 1) % btns.length), 2600);
    }, { threshold: 0.4 }).observe(looks);
  }

  // ---------- The sample novel's contents come in when the band is on screen ----------
  const contents = document.querySelector(".contents");
  if (contents) {
    new IntersectionObserver(([e], o) => {
      if (e.isIntersecting) { contents.classList.add("in"); o.disconnect(); }
    }, { threshold: 0.3 }).observe(contents);
  }

  // ---------- Night on a timer: scrolling moves the clock; at 21:00 the page goes dark ----------
  const night = document.querySelector(".night");
  if (night) {
    const hh = night.querySelector(".hh");
    const mm = night.querySelector(".mm");
    let ticking = false;
    const tick = () => {
      ticking = false;
      const r = night.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
      const minutes = Math.min(10, Math.floor((p / 0.55) * 10));
      const t = 20 * 60 + 50 + minutes;
      hh.textContent = String(Math.floor(t / 60));
      mm.textContent = String(t % 60).padStart(2, "0");
      // Dusk falls over the last minutes before nine, then it is night.
      const d = Math.min(1, Math.max(0, (p - 0.12) / 0.43));
      night.style.setProperty("--glow", Math.min(1, d * 2.2).toFixed(3));
      const dusk = Math.min(1, Math.max(0, (d - 0.5) / 0.35));
      night.style.setProperty("--dusk", dusk.toFixed(3));
      night.classList.toggle("dusk", dusk > 0.55);
      night.classList.toggle("dark", minutes >= 10);
    };
    addEventListener("scroll", () => {
      if (!ticking) { ticking = true; requestAnimationFrame(tick); }
    }, { passive: true });
    tick();
  }
})();
