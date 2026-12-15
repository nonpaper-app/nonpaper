import { useEffect, useMemo, useRef, useState } from "react";
import type { Production } from "../screenplay/production";
import { useTranslation } from "react-i18next";
import { isDesktop } from "../desktop/tauriFs";
import { printPdf } from "../publish/handoff";
import { BookOpen, Globe, Clapperboard, Cloud, FileCode2, FileText, FileType2, FolderArchive, ListTree, Sigma, Table2, LoaderCircle, Printer, X, type LucideIcon } from "lucide-react";
import { chaptersOf, download, fileName, type ExportSource } from "../export/source";
import { epubDefault, presets, type EpubLayout, type PrintLayout } from "../export/layout";
import { foreignFonts } from "../export/compile";
import { itemFormats, type ItemFormat } from "../export/items";
import { EpubLayoutEditor, PlaceholdersList, PrintLayoutEditor, ReplacementsEditor, SectionsEditor } from "./LayoutEditor";
import type { Paper } from "../export/pdf";
import { Segmented } from "./SettingsDialog";

/** pdf-lib and fflate return plain bytes: a Blob takes them as they are. */
const part = (u: Uint8Array) => u as Uint8Array<ArrayBuffer>;

type Format = "pdf" | "docx" | "odt" | "epub" | "html" | "txt" | "md" | "fdx" | "fountain" | "storyboard" | "latex" | "mmd" | "opml" | "csv" | "items";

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

/** The manuscript as the binder has it, for other programs: not a book, but its items. */
const ofItems: { id: Format; icon: LucideIcon; ext: string }[] = [
  { id: "items", icon: FolderArchive, ext: "zip" },
  { id: "opml", icon: ListTree, ext: "opml" },
  { id: "csv", icon: Table2, ext: "csv" },
];
const aboutItems = (f: Format) => ofItems.some((o) => o.id === f);
const prose: { id: Format; icon: LucideIcon; ext: string }[] = [
  { id: "pdf", icon: FileText, ext: "pdf" },
  { id: "docx", icon: FileType2, ext: "docx" },
  { id: "odt", icon: FileType2, ext: "odt" },
  { id: "epub", icon: BookOpen, ext: "epub" },
  { id: "html", icon: Globe, ext: "html" },
  { id: "txt", icon: FileText, ext: "txt" },
  { id: "md", icon: FileCode2, ext: "md" },
  { id: "mmd", icon: FileCode2, ext: "md" },
  { id: "latex", icon: Sigma, ext: "tex" },
  ...ofItems,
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
    ...ofItems,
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
  const frame = useRef<HTMLIFrameElement>(null);
  const [preview, setPreview] = useState<{ url?: string; text?: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  // Word files can also go to Google Docs, to share and comment there.
  const [gdocs, setGdocs] = useState<"busy" | "failed" | "opened" | null>(null);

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
  // Plays, monologues, radio and comics have their own layout; storyboards and Final Draft go only where they make sense.
  const script = kind === "screenplay" ? (src?.scriptFormat ?? "film") : undefined;
  // A format of the writer's own (screenplay/own.ts) is drawn by the same two exports, even when it starts from the film's.
  const otherScript = script && script !== "film" ? script : script && src?.ownScript ? "stage" : undefined;
  const list = formats[kind].filter((f) => !otherScript || (f.id !== "storyboard" && (f.id !== "fdx" || otherScript === "stage")));
  const current = list.find((f) => f.id === format) ?? list[0];
  // One list of replacements for every format: it is kept with the print layout.
  const replacements = layout.replacements;
  const sections = layout.sections;
  // What a type is (a part, a chapter, a scene) decides where chapters start: only that rebuilds them.
  const likes = JSON.stringify((sections ?? []).map((s) => [s.id, s.like]));
  const chapters = useMemo(
    () => (src?.nodes && src.kind !== "screenplay" ? chaptersOf(src.nodes, docs(), sections) : src?.chapters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [src, likes],
  );
  const full = useMemo(() => (src && chapters ? { ...src, author, replacements, sections, chapters } : null), [src, chapters, author, replacements, sections]);
  const [itemFormat, setItemFormat] = useState<ItemFormat>("md");
  const missingFonts = useMemo(() => (full && full.kind !== "screenplay" ? foreignFonts(full) : []), [full]);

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
      contents: t("export.labels.contents", { lng }),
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
        if (aboutItems(current.id)) {
          const { itemRows, itemsZip, toCsv, toOpml } = await import("../export/items");
          if (current.id === "opml") blob = new Blob([toOpml(full)], { type: "text/x-opml;charset=utf-8" });
          else if (current.id === "csv") {
            const column = (c: string) => t(`export.table.${c}`);
            const rows = itemRows(full, docs(), {
              columns: {
                position: column("position"),
                title: column("title"),
                type: column("type"),
                status: column("status"),
                label: column("label"),
                keywords: column("keywords"),
                synopsis: column("synopsis"),
                words: column("words"),
                characters: column("characters"),
                target: column("target"),
                when: column("when"),
                book: column("book"),
              },
              yes: t("printBoard.yes"),
              no: t("printBoard.no"),
              type: (id) => t(`sections.names.${id}`, { defaultValue: t(`matter.${id}`, { defaultValue: id }) }),
            });
            blob = new Blob([toCsv(rows, i18n.language)], { type: "text/csv;charset=utf-8" });
          } else {
            const zip = await itemsZip(full, docs(), { format: itemFormat, layout, labels: { ...labels, picture: t("export.labels.picture", { lng: lang }) } });
            blob = new Blob([part(zip)], { type: "application/zip" });
          }
        } else if (current.id === "latex") {
          const { toLatex } = await import("../export/latex");
          const book = toLatex(full, layout, labels);
          const name = fileName(full.title, "tex");
          // With pictures, the file and its folder of images travel together.
          if (Object.keys(book.files).length) {
            const { strToU8, zipSync } = await import("fflate");
            blob = new Blob([part(zipSync({ [name]: strToU8(book.tex), ...book.files }))], { type: "application/zip" });
          } else blob = new Blob([book.tex], { type: "text/x-tex;charset=utf-8" });
        } else if (otherScript && (current.id === "pdf" || current.id === "docx")) {
          const own = {
            writtenBy: labels.writtenBy,
            contd: labels.contd,
            cast: t("export.labels.script.cast", { lng: lang }),
            sound: t("export.labels.script.sound", { lng: lang }),
            music: t("export.labels.script.music", { lng: lang }),
            panel: t("export.labels.script.panel", { lng: lang }),
            page: t("export.labels.script.page", { lng: lang }),
            panels: (n: number) => t("export.labels.script.panels", { count: n, lng: lang }),
            duration: (time: string) => t("export.labels.script.duration", { time, lng: lang }),
          };
          if (current.id === "pdf") {
            const { scriptPdf } = await import("../export/scriptPdf");
            blob = new Blob([part(await scriptPdf(full, { paper, titlePage, labels: own }))], { type: "application/pdf" });
          } else {
            const { scriptDocx } = await import("../export/scriptDocx");
            blob = await scriptDocx(full, { paper, titlePage, labels: own });
          }
        } else if (current.id === "pdf" && kind === "screenplay") {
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
        } else if (current.id === "odt") {
          const { toOdt } = await import("../export/odt");
          blob = new Blob([part(await toOdt(full, layout, labels, coverPage ? await cover?.() : undefined))], { type: "application/vnd.oasis.opendocument.text" });
        } else if (current.id === "html") {
          const { toHtml } = await import("../export/html");
          const lang = full.language;
          const html = toHtml(
            full,
            ebook,
            { contents: t("export.labels.contents", { lng: lang }), start: t("export.labels.start", { lng: lang }), cover: t("export.labels.cover", { lng: lang }) },
            await cover?.(),
          );
          blob = new Blob([html], { type: "text/html;charset=utf-8" });
        } else if (current.id === "txt") {
          const { toPlainText } = await import("../export/plainText");
          blob = new Blob([toPlainText(full, { picture: t("export.labels.picture", { lng: full.language }) })], { type: "text/plain;charset=utf-8" });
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
            current.id === "fdx" ? toFdx(full, labels) : current.id === "fountain" ? toFountain(full, docs(), labels) : toMarkdown(full, docs(), current.id === "mmd" ? "multimarkdown" : "markdown");
          blob = new Blob([s], { type: current.id === "fdx" ? "application/xml" : "text/plain" });
        }
        if (!alive) return;
        // The HTML book shows as a page, like the PDF; other text formats as their text.
        const isPdf = blob.type === "application/pdf" || blob.type.startsWith("text/html");
        const isText = !isPdf && (blob.type.startsWith("text/") || blob.type === "application/xml");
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
  }, [open, full, current.id, layout, ebook, paper, titlePage, sceneNumbers, labels, coverPage, production, onlyRevised, itemFormat]);

  const usesStandard = kind !== "screenplay" && (current.id === "pdf" || current.id === "docx" || current.id === "odt" || current.id === "latex");
  const usesPaper = kind === "screenplay" && (current.id === "pdf" || current.id === "docx" || current.id === "storyboard");
  const name = full ? fileName(current.id === "storyboard" ? `${full.title} – storyboard` : full.title, current.id === "latex" && preview?.blob.type === "application/zip" ? "zip" : current.ext) : "";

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
            <h2 id="export-title" className="text-[21px] font-medium">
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
                <div key={f.id}>
                {f.id === "items" && <p className="px-2.5 pt-3 pb-1 text-[12.5px] font-semibold text-graphite">{t("export.byItem")}</p>}
                <button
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
                    <span className="block text-[14px] font-medium">{t(`export.formats.${["items", "opml", "csv", "mmd", "latex"].includes(f.id) ? "other" : kind}.${f.id}.name`)}</span>
                    <span className="block text-[12.5px] leading-snug text-graphite">
                      {otherScript && (f.id === "pdf" || f.id === "docx" || f.id === "fountain")
                        ? t(f.id === "pdf" && src?.ownScript ? "ownScript.pdfHint" : f.id === "pdf" ? `export.scriptHints.pdf.${otherScript}` : f.id === "docx" ? "export.scriptHints.docx" : "export.scriptHints.fountain")
                        : t(`export.formats.${["items", "opml", "csv", "mmd", "latex"].includes(f.id) ? "other" : kind}.${f.id}.hint`)}
                    </span>
                  </span>
                </button>
                </div>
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

              {usesStandard && <PrintLayoutEditor layout={layout} onChange={onPrintLayout} missingFonts={current.id === "pdf" ? missingFonts : []} />}
              {(current.id === "epub" || current.id === "html") && <EpubLayoutEditor layout={ebook} onChange={onEpubLayout} />}
              {current.id === "items" && kind !== "screenplay" && (
                <div>
                  <p className="mb-1 text-[12.5px] font-semibold text-graphite">{t("export.itemFormat")}</p>
                  <Segmented value={itemFormat} onChange={setItemFormat} options={itemFormats.map((f) => ({ value: f, label: t(`export.itemFormats.${f}`) }))} />
                </div>
              )}
              {kind !== "screenplay" && !aboutItems(current.id) && (
                <>
                  <SectionsEditor value={sections ?? []} onChange={(s) => onPrintLayout({ ...layout, sections: s.length ? s : undefined })} />
                  <ReplacementsEditor value={replacements ?? []} onChange={(r) => onPrintLayout({ ...layout, replacements: r })} />
                  <PlaceholdersList />
                </>
              )}

              {usesPaper && (
                <div>
                  <p className="mb-1 text-[12.5px] font-semibold text-graphite">{t("export.paper")}</p>
                  {script === "film" && current.id === "pdf" && production?.lock ? (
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
                  {!otherScript && <label className="flex items-center gap-2">
                    <input type="checkbox" checked={sceneNumbers} onChange={(e) => setSceneNumbers(e.target.checked)} className="accent-pencil-blue" />
                    {t("export.sceneNumbers")}
                  </label>}
                  {!otherScript && current.id === "pdf" && !!production?.revisions?.length && (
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
            {!error && preview?.url && <iframe ref={frame} title={t("export.preview")} src={preview.blob.type === "application/pdf" ? `${preview.url}#view=FitH&toolbar=0` : preview.url} className="h-full w-full border-0" />}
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
          {gdocs && gdocs !== "busy" && (
            <span role="status" className={`text-[13px] ${gdocs === "failed" ? "text-pencil-red" : "text-graphite"}`}>
              {t(gdocs === "failed" ? "export.googleFailed" : "export.googleOpened")}
            </span>
          )}
          <div className="ml-auto flex gap-2">
            {current.id === "docx" && (
              <button
                type="button"
                disabled={!preview || busy || error || gdocs === "busy"}
                title={t("export.googleHint")}
                onClick={async () => {
                  if (!preview || !full) return;
                  setGdocs("busy");
                  try {
                    const { sendToGoogleDocs } = await import("../connectors/google");
                    const { openUrl } = await import("../publish/handoff");
                    const url = await sendToGoogleDocs(full.title, preview.blob, i18n.language);
                    if (!url) return setGdocs(null);
                    await openUrl(url);
                    setGdocs("opened");
                  } catch (e) {
                    console.error(e);
                    setGdocs("failed");
                  }
                }}
                className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] hover:bg-desk-deep disabled:opacity-40"
              >
                {gdocs === "busy" ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Cloud size={14} aria-hidden />}
                {t("export.google")}
              </button>
            )}
            {current.id === "pdf" && (
              <button
                type="button"
                disabled={!preview || busy || error}
                title={isDesktop() ? t("export.printHint") : undefined}
                onClick={() => preview && void printPdf(preview.blob, name, frame.current).catch((e) => (console.error(e), setError(true)))}
                className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] hover:bg-desk-deep disabled:opacity-40"
              >
                <Printer size={14} aria-hidden />
                {t("export.print")}
              </button>
            )}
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
