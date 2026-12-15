import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SquareArrowOutUpRight, X } from "lucide-react";
import type { BinderNode } from "../data/sample";
import { embedUrl } from "../media/video";

/** A document kept in sight in its own small panel while writing another one: to read, look at or listen to. */
export function QuickReference({ node, html, onOpen, onClose }: { node: BinderNode; html: string; onOpen: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [at, setAt] = useState(() => ({ x: Math.max(16, window.innerWidth - 420), y: 110 }));
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  return (
    <section
      aria-label={t("reference.label", { title: node.title })}
      style={{ left: at.x, top: at.y }}
      className="fixed z-40 flex h-96 max-h-[80vh] min-h-48 w-96 min-w-64 max-w-[90vw] resize flex-col overflow-hidden rounded-lg bg-paper shadow-[0_0_0_1px_var(--color-rule),0_24px_50px_-20px_rgb(0_0_0/0.5)]"
    >
      <header
        className="flex cursor-move touch-none items-center gap-1 border-b border-rule bg-chrome py-1.5 pr-1.5 pl-3"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          grab.current = { dx: e.clientX - at.x, dy: e.clientY - at.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!grab.current) return;
          setAt({ x: Math.min(window.innerWidth - 80, Math.max(-200, e.clientX - grab.current.dx)), y: Math.min(window.innerHeight - 40, Math.max(0, e.clientY - grab.current.dy)) });
        }}
        onPointerUp={() => (grab.current = null)}
      >
        <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{node.title}</h2>
        <button type="button" onClick={onOpen} title={t("reference.open")} aria-label={t("reference.open")} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
          <SquareArrowOutUpRight size={14} aria-hidden />
        </button>
        <button type="button" onClick={onClose} title={t("reference.close")} aria-label={t("reference.close")} className="rounded p-1 text-graphite hover:bg-desk-deep hover:text-ink">
          <X size={15} aria-hidden />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        <ReferenceBody node={node} html={html} />
      </div>
    </section>
  );
}

/** What a document shows when it is only looked at: its text, or the picture, PDF or video itself. */
export function ReferenceBody({ node, html }: { node: BinderNode; html: string }) {
  const { t } = useTranslation();
  const frame = node.url ? embedUrl(node.url) : null;
  return node.kind !== "media" ? (
          <div className="manuscript px-5 py-4 [--book-size:15px]">
            {node.synopsis && <p className="mb-3 text-[13.5px] text-graphite italic">{node.synopsis}</p>}
            {html.replace(/<[^>]+>/g, "").trim() || html.includes("<img") ? <div className="ProseMirror !min-h-0 !whitespace-normal" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="text-[13.5px] text-graphite">{t("reference.empty")}</p>}
          </div>
        ) : frame ? (
          <iframe src={frame} title={node.title} className="size-full border-0" allow="fullscreen; encrypted-media; picture-in-picture" />
        ) : node.outside ? (
          <p className="p-5 text-[13.5px] break-all text-graphite">{node.outside.path ?? node.outside.name}</p>
        ) : node.mime === "application/pdf" ? (
          <iframe src={node.src} title={node.title} className="size-full border-0" />
        ) : node.mime?.startsWith("video/") ? (
          <video src={node.src} controls className="size-full" />
        ) : (
          <img src={node.src} alt={node.title} className="w-full" />
        );
}
