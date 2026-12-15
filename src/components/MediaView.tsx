import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { embedUrl, videoSite } from "../media/video";
import { openUrl } from "../publish/handoff";
import { OutsideView } from "./OutsideView";

/** Research photos, PDFs and videos (files or links), opened alongside the rest of the project. */
export function MediaView({ node, onChange }: { node: BinderNode; onChange: (patch: Partial<BinderNode>) => void }) {
  const { t } = useTranslation();
  const isPdf = node.mime === "application/pdf";
  const isLink = node.url !== undefined;
  const isVideo = node.mime?.startsWith("video/");
  const frame = "bg-paper shadow-[0_0_0_1px_var(--color-rule),0_18px_40px_-28px_rgba(31,38,34,0.45)]";
  if (node.outside) return <OutsideView key={node.id} node={node} onChange={onChange} />;
  return (
    <figure className={`mx-auto flex h-full max-w-[60rem] flex-col ${isLink ? "justify-center" : ""}`}>
      {isLink ? (
        <VideoLink node={node} onChange={onChange} frame={frame} />
      ) : isPdf ? (
        <object
          data={node.src}
          type="application/pdf"
          aria-label={t("media.pdf")}
          className="min-h-0 w-full flex-1 rounded-[3px] bg-paper shadow-[0_0_0_1px_var(--color-rule)]"
        />
      ) : isVideo ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <video src={node.src} controls className={`max-h-full max-w-full ${frame}`} aria-label={node.title} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <img src={node.src} alt={node.title} className={`max-h-full max-w-full p-3 pb-10 ${frame}`} />
        </div>
      )}
      <figcaption className="mt-3 text-center text-[15px] text-graphite italic">{node.title}</figcaption>
      {node.aiBy && <p className="mt-1 text-center text-[12.5px] text-graphite">{t("reference.caption", { model: node.aiBy })}</p>}
    </figure>
  );
}

/** A video on the web: its player when the site has one, the link to change it, and a way out to the site. */
function VideoLink({ node, onChange, frame }: { node: BinderNode; onChange: (patch: Partial<BinderNode>) => void; frame: string }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(node.url ?? "");
  const [editing, setEditing] = useState(!node.url);
  const player = node.url ? embedUrl(node.url) : null;

  const save = () => {
    const url = draft.trim();
    if (!url) return;
    const site = videoSite(url);
    // A new item takes the site's name, so the binder says what it is; a title the writer chose stays.
    onChange({ url, ...(node.title === t("media.videoUntitled") && site && { title: `${t("media.videoFrom", { site })}` }) });
    setEditing(false);
  };

  return (
    <div className="flex min-h-0 flex-col justify-center gap-3">
      {player && !editing && (
        <div className={`aspect-video w-full ${frame}`}>
          <iframe
            src={player}
            title={node.title}
            className="size-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}
      {node.url && !player && !editing && <p className="text-center text-[14px] text-graphite">{t("media.videoNoPlayer")}</p>}
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="mx-auto flex w-full max-w-xl flex-col gap-2"
        >
          <label htmlFor={`url-${node.id}`} className="text-[14px] font-medium">
            {t("media.videoLink")}
          </label>
          <div className="flex gap-2">
            <input
              id={`url-${node.id}`}
              type="url"
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              className="min-w-0 flex-1 rounded-md border border-rule bg-paper px-3 py-2 text-[14px] focus:border-ink focus:outline-none"
            />
            <button type="submit" className="rounded-md bg-ink px-3 py-2 text-[14px] text-paper disabled:opacity-40" disabled={!draft.trim()}>
              {t("media.videoSave")}
            </button>
          </div>
          <p className="text-[12.5px] text-graphite">{t("media.videoHint")}</p>
        </form>
      ) : (
        <p className="flex justify-center gap-4 text-[13px] text-graphite">
          <a
            href={node.url}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              // The desktop app opens it in the browser, not inside its own window.
              e.preventDefault();
              if (node.url) void openUrl(node.url);
            }}
            className="inline-flex items-center gap-1 hover:text-ink hover:underline">
            <ExternalLink size={13} aria-hidden />
            {t("media.videoOpen", { site: videoSite(node.url ?? "") })}
          </a>
          <button type="button" onClick={() => setEditing(true)} className="hover:text-ink hover:underline">
            {t("media.videoChange")}
          </button>
        </p>
      )}
    </div>
  );
}
