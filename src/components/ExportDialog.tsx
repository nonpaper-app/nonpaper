import { useEffect, useMemo, useRef, useState } from "react";
import type { Production } from "../screenplay/production";
import { useTranslation } from "react-i18next";
import { BookOpen, Clapperboard, FileCode2, FileText, FileType2, LoaderCircle, X, type LucideIcon } from "lucide-react";
import { download, fileName, type ExportSource } from "../export/source";
import { epubDefault, presets, type EpubLayout, type PrintLayout } from "../export/layout";
import { EpubLayoutEditor, PrintLayoutEditor } from "./LayoutEditor";
import type { Paper } from "../export/pdf";
import { Segmented } from "./SettingsDialog";

/** pdf-lib and fflate return plain bytes: a Blob takes them as they are. */
const part = (u: Uint8Array) => u as Uint8Array<ArrayBuffer>;

type Format = "pdf" | "docx" | "epub" | "md" | "fdx" | "fountain" | "storyboard";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Built when the dialog opens, from the latest text. */
  source: () => ExportSource;
  docs: () => Record<string, string>;
  author: string;
  onAuthor: (name: string) => void;
  /** The book's layout, saved in the project. Unset: a starting point from the manuscript's language. */
  printLayout?: PrintLayout;
  onPrintLayout: (l: PrintLayout) => void;
  epubLayout?: EpubLayout;
  onEpubLayout: (l: EpubLayout) => void;
  /** The front cover as a JPEG, if the writer made one (Book › Cover). */
  cover?: () => Promise<Uint8Array | undefined>;
  /** Whether the writer made a cover: offers it as the first page of the PDF and the DOCX. */
  hasCover?: boolean;
  /** Screenplay production draft: revisions and locked pages. */
  production?: Production;
}

const prose: { id: Format; icon: LucideIcon; ext: string }[] = [
  { id: "pdf", icon: FileText, ext: "pdf" },
  { id: "docx", icon: FileType2, ext: "docx" },
  { id: "epub", icon: BookOpen, ext: "epub" },
  { id: "md", icon: FileCode2, ext: "md" },
];
const formats: Record<ExportSource["kind"], { id: Format; icon: LucideIcon; ext: string }[]> = {
  novel: prose,
  essay: prose,
  screenplay: [
    { id: "pdf", icon: FileText, ext: "pdf" },
    { id: "docx", icon: FileType2, ext: "docx" },
    { id: "fdx", icon: FileType2, ext: "fdx" },
    { id: "fountain", icon: FileCode2, ext: "fountain" },
    { id: "storyboard", icon: Clapperboard, ext: "pdf" },
  ],
};

/** Export: pick a format and its standard, see the real result, save the file. */
export function ExportDialog({ open, onClose, source, docs, author, onAuthor, printLayout, onPrintLayout, epubLayout, onEpubLayout, cover, hasCover, production }: Props) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState<ExportSource | null>(null);
  const [format, setFormat] = useState<Format>("pdf");
  const [paper, setPaper] = useState<Paper>(i18n.language.startsWith("it") ? "a4" : "letter");
  const [titlePage, setTitlePage] = useState(true);
  const [coverPage, setCoverPage] = useState(true);
  const [onlyRevised, setOnlyRevised] = useState(false);
  const [sceneNumbers, setSceneNumbers] = useState(false);
  const [preview, setPreview] = useState<{ url?: string; text?: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setSrc(source());
    }
    if (!open && d.open) d.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const kind = src?.kind ?? "novel";
  const layout = printLayout ?? presets[(src?.language ?? i18n.language).startsWith("it") ? "cartella" : "shunn"];
  const ebook = epubLayout ?? epubDefault;
  const list = formats[kind];
  const current = list.find((f) => f.id === format) ?? list[0];
  const full = useMemo(() => (src ? { ...src, author } : null), [src, author]);

  // Words inside the document follow the manuscript's language, not the interface's.
  const labels = useMemo(() => {
    const lng = src?.language ?? i18n.language;
    const nf = new Intl.NumberFormat(lng);
    return {
      writtenBy: t("export.labels.writtenBy", { lng }),
      more: t("export.labels.more", { lng }),
      contd: t("export.labels.contd", { lng }),
      omitted: t("export.labels.omitted", { lng }),
      revision: (colour: string, date: string) =>
        t("screenplay.revisionLabel", {
          lng,
          colour: t(`screenplay.colours.${colour}`, { lng }),
          date: date ? new Date(date).toLocaleDateString(lng, { day: "numeric", month: "numeric", year: "2-digit" }) : "",
        }).trim(),
      by: t("export.labels.by", { lng }),
      aboutWords: (n: number) => t("export.labels.aboutWords", { n: nf.format(n), lng }),
      charsAndCartelle: (chars: number, c: number) => t("export.labels.charsAndCartelle", { chars: nf.format(chars), count: c, lng }),
    };
  }, [t, i18n.language, src?.language]);


  // Build the real file every time an option changes: the preview is exactly what will be saved.
  useEffect(() => {
    if (!open || !full) return;
    let alive = true;
    setBusy(true);
    setError(false);
    const id = window.setTimeout(async () => {
      try {
        let blob: Blob;
        const lang = full.language;
        if (current.id === "pdf" && kind === "screenplay") {
          const { screenplayPdf } = await import("../export/screenplayPdf");
          blob = new Blob([part(await screenplayPdf(full, { paper: production?.lock?.paper ?? paper, titlePage, sceneNumbers, labels, production, onlyRevised: onlyRevised && !!production?.revisions?.length }))], { type: "application/pdf" });
        } else if (current.id === "pdf") {
          const { manuscriptPdf } = await import("../export/manuscriptPdf");
          let pdf = await manuscriptPdf(full, layout, labels);
          const jpeg = coverPage ? await cover?.() : undefined;
          if (jpeg) pdf = await (await import("../export/coverPage")).withCoverPage(pdf, jpeg);
          blob = new Blob([part(pdf)], { type: "application/pdf" });
        } else if (current.id === "storyboard") {
          const { storyboardPdf } = await import("../export/storyboardPdf");
          blob = new Blob(
            [
              part(await storyboardPdf(full, paper, {
                shot: (n) => t("storyboard.shot", { n, lng: lang }),
                size: (s) => t(`storyboard.sizes.${s}`, { lng: lang }),
                move: (m) => t(`storyboard.moves.${m}`, { lng: lang }),
              })),
            ],
            { type: "application/pdf" },
          );
        } else if (current.id === "docx" && kind === "screenplay") {
          const { screenplayDocx } = await import("../export/screenplayDocx");
          blob = await screenplayDocx(full, { paper: production?.lock?.paper ?? paper, titlePage, sceneNumbers, labels, production });
        } else if (current.id === "docx") {
          const { manuscriptDocx } = await import("../export/docx");
          blob = await manuscriptDocx(full, layout, labels, coverPage ? await cover?.() : undefined);
        } else if (current.id === "epub") {
          const { toEpub } = await import("../export/epub");
          blob = new Blob(
            [
              part(await toEpub(full, ebook, {
                contents: t("export.labels.contents", { lng: lang }),
                start: t("export.labels.start", { lng: lang }),
                landmarks: t("export.labels.landmarks", { lng: lang }),
                titlePage: t("export.labels.titlePage", { lng: lang }),
                summary: t("export.labels.a11ySummary", { lng: lang }),
                cover: t("export.labels.cover", { lng: lang }),
              }, await cover?.())),
            ],
            { type: "application/epub+zip" },
          );
        } else {
          const { toFdx, toFountain, toMarkdown } = await import("../export/text");
          const s =
            current.id === "fdx" ? toFdx(full, labels) : current.id === "fountain" ? toFountain(full, docs(), labels) : toMarkdown(full, docs());
          blob = new Blob([s], { type: current.id === "fdx" ? "application/xml" : "text/plain" });
        }
        if (!alive) return;
        const isPdf = blob.type === "application/pdf";
        const isText = blob.type.startsWith("text/") || blob.type === "application/xml";
        setPreview((old) => {
          if (old?.url) URL.revokeObjectURL(old.url);
          return { blob, url: isPdf ? URL.createObjectURL(blob) : undefined };
        });
        if (isText) {
          const txt = await blob.text();
          if (alive) setPreview({ blob, text: txt.split("\n").slice(0, 80).join("\n") });
        }
      } catch (e) {
        console.error(e);
        if (alive) setError(true);
      } finally {
        if (alive) setBusy(false);
      }
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, full, current.id, layout, ebook, paper, titlePage, sceneNumbers, labels, coverPage, production, onlyRevised]);

  const usesStandard = kind !== "screenplay" && (current.id === "pdf" || current.id === "docx");
  const usesPaper = kind === "screenplay" && (current.id === "pdf" || current.id === "docx" || current.id === "storyboard");
  const name = full ? fileName(current.id === "storyboard" ? `${full.title} – storyboard` : full.title, current.ext) : "";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="export-title"
      className="settings m-auto h-[min(48rem,95vh)] w-[min(76rem,97vw)] overflow-hidden rounded-xl bg-paper p-0 text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_80px_-30px_rgb(0_0_0/0.6)]"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start gap-3 border-b border-rule px-6 pt-5 pb-4">
          <div className="mr-auto">
            <h2 id="export-title" className="font-display text-[21px] font-medium">
              {t("export.title")}
            </h2>
            <p className="mt-0.5 text-[13px] text-graphite">{t(`export.intro.${kind}`)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("export.close")} className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink">
            <X size={17} />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[23rem_1fr]">
          <div className="min-h-0 overflow-y-auto border-r border-rule bg-chrome px-4 py-4">
            <div role="radiogroup" aria-label={t("export.format")} className="space-y-1">
              {list.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={current.id === f.id}
                  onClick={() => setFormat(f.id)}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left ${
                    current.id === f.id ? "bg-paper shadow-[0_0_0_1px_var(--color-rule)]" : "hover:bg-desk-deep"
                  }`}
                >
                  <f.icon size={16} className="mt-0.5 shrink-0 text-graphite" aria-hidden />
                  <span>
                    <span className="block text-[14px] font-medium">{t(`export.formats.${kind}.${f.id}.name`)}</span>
                    <span className="block text-[12.5px] leading-snug text-graphite">{t(`export.formats.${kind}.${f.id}.hint`)}</span>
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-5 space-y-4 border-t border-rule pt-4">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-semibold text-graphite">{t("export.author")}</span>
                <input
                  value={author}
                  onChange={(e) => onAuthor(e.target.value)}
                  placeholder={t("export.authorPlaceholder")}
                  className="w-full rounded-md border border-rule bg-paper px-2 py-1 text-[13.5px] focus:border-pencil-blue focus:outline-none"
                />
              </label>

              {usesStandard && <PrintLayoutEditor layout={layout} onChange={onPrintLayout} />}
              {current.id === "epub" && <EpubLayoutEditor layout={ebook} onChange={onEpubLayout} />}

              {usesPaper && (
                <div>
                  <p className="mb-1 text-[12.5px] font-semibold text-graphite">{t("export.paper")}</p>
                  {kind === "screenplay" && current.id === "pdf" && production?.lock ? (
                    <p className="text-[13px] text-graphite">{t("export.paperLocked", { paper: t(`export.papers.${production.lock.paper}`) })}</p>
                  ) : (
                    <Segmented
                      value={paper}
                      onChange={setPaper}
                      options={(["a4", "letter"] as const).map((p) => ({ value: p, label: t(`export.papers.${p}`) }))}
                    />
                  )}
                </div>
              )}

              {kind === "screenplay" && (current.id === "pdf" || current.id === "docx") && (
                <div className="space-y-1.5 text-[13.5px]">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={titlePage} onChange={(e) => setTitlePage(e.target.checked)} className="accent-pencil-blue" />
                    {t("export.titlePage")}
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={sceneNumbers} onChange={(e) => setSceneNumbers(e.target.checked)} className="accent-pencil-blue" />
                    {t("export.sceneNumbers")}
                  </label>
                  {current.id === "pdf" && !!production?.revisions?.length && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={onlyRevised} onChange={(e) => setOnlyRevised(e.target.checked)} className="accent-pencil-blue" />
                      {t("export.onlyRevised")}
                    </label>
                  )}
                </div>
              )}
              {hasCover && kind !== "screenplay" && (current.id === "pdf" || current.id === "docx") && (
                <label className="flex items-center gap-2 text-[13.5px]">
                  <input type="checkbox" checked={coverPage} onChange={(e) => setCoverPage(e.target.checked)} className="accent-pencil-blue" />
                  {t("export.coverPage")}
                </label>
              )}
              {current.id === "epub" && <p className="text-[12px] leading-snug text-graphite">{t("export.epubNote")}</p>}
            </div>
          </div>

          <div className="relative min-h-0 bg-desk-deep">
            {busy && (
              <p className="absolute top-3 right-4 z-10 flex items-center gap-1.5 rounded-md bg-paper/90 px-2 py-1 text-[12.5px] text-graphite">
                <LoaderCircle size={13} className="animate-spin" aria-hidden />
                {t("export.building")}
              </p>
            )}
            {error && <p className="p-6 text-pencil-red">{t("export.failed")}</p>}
            {!error && preview?.url && <iframe title={t("export.preview")} src={`${preview.url}#view=FitH&toolbar=0`} className="h-full w-full border-0" />}
            {!error && preview?.text !== undefined && (
              <pre className="h-full overflow-auto bg-paper px-6 py-5 font-['Courier_Prime',monospace] text-[13px] leading-snug whitespace-pre-wrap">{preview.text}</pre>
            )}
            {!error && preview && !preview.url && preview.text === undefined && (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-10 text-center">
                <BookOpen size={26} className="text-graphite" aria-hidden />
                <p className="max-w-[46ch] text-[14px]">{t(`export.ready.${current.id}`, { size: (preview.blob.size / 1024).toFixed(0) })}</p>
              </div>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center gap-4 border-t border-rule px-6 py-3">
          <span className="truncate font-mono text-[12.5px] text-graphite">{name}</span>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-[13.5px] hover:bg-desk-deep">
              {t("export.cancel")}
            </button>
            <button
              type="button"
              disabled={!preview || busy || error}
              onClick={() => preview && download(preview.blob, name)}
              className="rounded-md bg-ink px-3.5 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40"
            >
              {t("export.save")}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
