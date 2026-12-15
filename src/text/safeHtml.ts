/** A document's HTML made safe to show outside the editor: no scripts, frames, handlers or script links. */
export function safeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.body.querySelectorAll("script,style,iframe,object,embed,link,meta,base,form,svg,math,template,video,audio").forEach((e) => e.remove());
  for (const el of doc.body.querySelectorAll("*"))
    for (const a of [...el.attributes]) {
      const value = a.value.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
      const link = a.name === "href" || a.name === "src";
      if (a.name.startsWith("on") || a.name === "srcset" || (link && !/^(https?:|mailto:|data:image\/|blob:|#)/.test(value))) el.removeAttribute(a.name);
      // A picture is shown only when it is in the project: nothing is fetched from the web by opening a document.
      else if (a.name === "src" && /^https?:/.test(value)) el.removeAttribute(a.name);
      else if (a.name === "style" && /url\(|expression|position|@import/.test(value)) el.removeAttribute(a.name);
    }
  return doc.body.innerHTML;
}
