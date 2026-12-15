/**
 * Videos from a link: the address that plays them inside Nonpaper (YouTube, Vimeo, Google Drive),
 * or null when the site has no player that can be embedded (the link then opens in the browser).
 */
export function embedUrl(link: string): string | null {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  if (host === "youtu.be") return youtube(u.pathname.slice(1), u);
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    const v = u.searchParams.get("v") ?? /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname)?.[1];
    return v ? youtube(v, u) : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = /\/(?:video\/)?(\d+)/.exec(u.pathname)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host === "drive.google.com") {
    const id = /\/file\/d\/([^/]+)/.exec(u.pathname)?.[1] ?? u.searchParams.get("id");
    return id ? `https://drive.google.com/file/d/${id}/preview` : null;
  }
  return null;
}

/** YouTube's privacy-enhanced player, from the start time of the link when it has one. */
function youtube(id: string, u: URL) {
  if (!/^[\w-]{6,}$/.test(id)) return null;
  const t = u.searchParams.get("t") ?? u.searchParams.get("start");
  const seconds = t ? parseTime(t) : 0;
  return `https://www.youtube-nocookie.com/embed/${id}${seconds ? `?start=${seconds}` : ""}`;
}

function parseTime(t: string) {
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/** A short name for a video link, for the binder and the board: the site's name. */
export function videoSite(link: string): string {
  try {
    const host = new URL(link).hostname.replace(/^(www|m)\./, "");
    if (host.includes("youtu")) return "YouTube";
    if (host.includes("vimeo")) return "Vimeo";
    if (host === "drive.google.com") return "Google Drive";
    return host;
  } catch {
    return "";
  }
}
