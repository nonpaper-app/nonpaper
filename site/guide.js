// The guide's contents: a marker slides to the section being read, and the rail fills as you go.
(() => {
  const toc = document.querySelector(".guide-toc ol");
  if (!toc) return;
  const links = [...toc.querySelectorAll("a")];
  const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  const mark = document.createElement("span");
  mark.className = "toc-mark";
  mark.setAttribute("aria-hidden", "true");
  const fill = document.createElement("span");
  fill.className = "toc-fill";
  fill.setAttribute("aria-hidden", "true");
  toc.append(fill, mark);

  let current = -1;
  function update() {
    const line = 140;
    let i = 0;
    heads.forEach((h, n) => { if (h && h.getBoundingClientRect().top <= line) i = n; });
    // At the very bottom the last section is the one being read, however short it is.
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) i = heads.length - 1;
    if (i !== current) {
      links[current]?.classList.remove("is-current");
      links[current]?.removeAttribute("aria-current");
      links[i].classList.add("is-current");
      links[i].setAttribute("aria-current", "location");
      links.forEach((a, n) => a.classList.toggle("is-read", n < i));
      current = i;
    }
    const li = links[i].parentElement;
    mark.style.transform = `translateY(${li.offsetTop}px)`;
    mark.style.height = `${li.offsetHeight}px`;
    // The fill runs through the current item in proportion to how far into its section you are.
    const top = heads[i].getBoundingClientRect().top + scrollY;
    const end = heads[i + 1] ? heads[i + 1].getBoundingClientRect().top + scrollY : document.documentElement.scrollHeight - innerHeight + line;
    const p = Math.min(1, Math.max(0, (scrollY + line - top) / Math.max(1, end - top)));
    fill.style.height = `${li.offsetTop + li.offsetHeight * p}px`;
  }
  let queued = false;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  update();
  requestAnimationFrame(() => toc.classList.add("is-ready"));
})();
