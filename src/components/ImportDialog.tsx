import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FileText,
  Folder,
  LoaderCircle,
  ScanText,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { loadPdf } from "../pdf/pdfjs";
import { importManuscript, type ManuscriptImport } from "../pdf/manuscript";
import type { DocumentImport } from "../import/structure";
import { AiPlanBadge } from "./AiPlanBadge";

interface Props {
  file: File | null;
  onClose: () => void;
  onImport: (
    result: ManuscriptImport,
    title: string,
    file: File,
    attach: boolean,
  ) => void;
}

/** A Word or OpenDocument file rather than a PDF. */
const documentFormat = (f: File) =>
  /\.docx$/i.test(f.name) ? "docx" : /\.odt$/i.test(f.name) ? "odt" : null;

/** Imports a manuscript from PDF, Word or OpenDocument: read locally, previewed, and the author decides. */
export function ImportDialog({ file, onClose, onImport }: Props) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [progress, setProgress] = useState<{
    page: number;
    total: number;
  } | null>(null);
  const [result, setResult] = useState<
    ManuscriptImport | DocumentImport | null
  >(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<[number, number]>([0, 0]);
  const [attach, setAttach] = useState(true);
  const fileTitle = file?.name.replace(/\.[^.]+$/, "") ?? "";
  const doc = result && "format" in result ? result : null;
  const title = doc?.title || fileTitle;
  const nf = new Intl.NumberFormat(i18n.language);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (file && !d.open) d.showModal();
    if (!file && d.open) d.close();
    if (!file) return;
    let alive = true;
    setResult(null);
    setError(false);
    setSelected([0, 0]);
    const format = documentFormat(file);
    if (format) {
      // Word and OpenDocument are read in one go: there are no pages to wait for.
      setProgress(null);
      file
        .arrayBuffer()
        .then(async (buf) => {
          const bytes = new Uint8Array(buf);
          const mod =
            format === "docx"
              ? await import("../import/docx")
              : await import("../import/odt");
          return "importDocx" in mod
            ? mod.importDocx(bytes, fileTitle)
            : mod.importOdt(bytes, fileTitle);
        })
        .then((r) => alive && setResult(r))
        .catch(() => alive && setError(true));
      return () => {
        alive = false;
      };
    }
    const url = URL.createObjectURL(file);
    loadPdf(url)
      .then((pdf) => {
        setProgress({ page: 0, total: pdf.numPages });
        return importManuscript(
          pdf,
          fileTitle,
          (page) => alive && setProgress({ page, total: pdf.numPages }),
        );
      })
      .then((r) => alive && setResult(r))
      .catch(() => alive && setError(true))
      .finally(() => URL.revokeObjectURL(url));
    return () => {
      alive = false;
    };
  }, [file, fileTitle]);

  const scenes = result?.chapters.reduce((n, c) => n + c.scenes.length, 0) ?? 0;
  const doubtful = result?.chapters.filter((c) => c.doubtful) ?? [];
  const scene = result?.chapters[selected[0]]?.scenes[selected[1]];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="import-title"
      className="settings m-auto h-[min(40rem,92vh)] w-[min(60rem,96vw)] overflow-hidden rounded-xl bg-paper p-0 text-ink shadow-[0_0_0_1px_var(--color-rule),0_30px_80px_-30px_rgb(0_0_0/0.6)]"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start gap-3 border-b border-rule px-6 pt-5 pb-4">
          <div className="mr-auto">
            <h2
              id="import-title"
              className="font-display text-[21px] font-medium"
            >
              {t("import.title", { file: title })}
            </h2>
            <p className="mt-0.5 text-[13px] text-graphite">
              {t("import.intro")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("import.cancel")}
            className="rounded-md p-1.5 text-graphite hover:bg-desk-deep hover:text-ink"
          >
            <X size={17} />
          </button>
        </header>

        {!result && !error && (
          <div className="flex flex-1 items-center justify-center gap-2 text-graphite">
            <LoaderCircle size={16} className="animate-spin" aria-hidden />
            {progress
              ? t("import.reading", {
                  page: progress.page,
                  total: progress.total,
                })
              : t("pdf.loading")}
          </div>
        )}
        {error && (
          <p className="flex-1 p-6 text-pencil-red">
            {t(
              file && documentFormat(file)
                ? "import.documentError"
                : "pdf.error",
            )}
          </p>
        )}

        {result?.scanned && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-10 text-center">
            <ScanText size={28} className="text-graphite" aria-hidden />
            <p className="max-w-[52ch] text-[15px]">{t("import.scanned")}</p>
            <p className="flex items-center gap-2 text-[13px] text-pencil-blue">
              <Sparkles size={14} aria-hidden />
              {t("import.ocr")} <AiPlanBadge />
            </p>
          </div>
        )}

        {result && !result.scanned && (
          <div className="grid min-h-0 flex-1 grid-cols-[18rem_1fr]">
            {/* The binder that will be created */}
            <div className="min-h-0 overflow-y-auto border-r border-rule bg-chrome px-3 py-3">
              <p className="mb-2 px-1 text-[12.5px] font-semibold text-graphite">
                {t("import.willCreate")}
              </p>
              <p className="flex items-center gap-1.5 px-1 py-0.5 text-[13.5px] font-medium">
                <Folder size={14} className="text-graphite" aria-hidden />
                {title}
              </p>
              <ul className="ml-3 border-l border-rule pl-2">
                {result.chapters.map((c, ci) => (
                  <li key={ci} className="mt-1">
                    <p className="flex items-center gap-1.5 px-1 py-0.5 text-[13.5px]">
                      <Folder size={14} className="text-graphite" aria-hidden />
                      <span className="truncate">{c.title}</span>
                      {c.doubtful && (
                        <TriangleAlert
                          size={13}
                          className="shrink-0 text-pencil-red"
                          aria-label={t("import.doubtHeading")}
                        />
                      )}
                    </p>
                    <ul className="ml-3">
                      {c.scenes.map((s, si) => {
                        const on = selected[0] === ci && selected[1] === si;
                        return (
                          <li key={si}>
                            <button
                              type="button"
                              onClick={() => setSelected([ci, si])}
                              aria-current={on}
                              className={`flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[13px] ${
                                on
                                  ? "bg-paper shadow-[0_0_0_1px_var(--color-rule)]"
                                  : "hover:bg-desk-deep"
                              }`}
                            >
                              <FileText
                                size={13}
                                className="shrink-0 text-graphite"
                                aria-hidden
                              />
                              <span className="truncate">{s.title}</span>
                              <span className="ml-auto text-[11.5px] text-graphite tabular-nums">
                                {nf.format(s.words)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>

            {/* Text preview and things to check */}
            <div className="min-h-0 overflow-y-auto px-8 py-5">
              <dl
                className={`mb-5 grid gap-3 text-[13px] ${doc ? "grid-cols-3" : "grid-cols-4"}`}
              >
                {[
                  ...(doc ? [] : [[t("import.stats.pages"), result.pages]]),
                  [t("import.stats.chapters"), result.chapters.length],
                  [t("import.stats.scenes"), scenes],
                  [t("import.stats.words"), result.words],
                ].map(([label, n]) => (
                  <div
                    key={label as string}
                    className="rounded-md bg-desk-deep px-3 py-2"
                  >
                    <dt className="text-graphite">{label}</dt>
                    <dd className="text-[17px] font-medium tabular-nums">
                      {nf.format(n as number)}
                    </dd>
                  </div>
                ))}
              </dl>

              <section aria-labelledby="import-checks" className="mb-6">
                <h3
                  id="import-checks"
                  className="mb-1.5 text-[13.5px] font-semibold"
                >
                  {t("import.checks")}
                </h3>
                {doc ? (
                  <ul className="space-y-1 text-[13px]">
                    <li>
                      {t(
                        doc.styled
                          ? "import.doc.styled"
                          : "import.doc.unstyled",
                      )}
                    </li>
                    <li>{t("import.doc.formatting")}</li>
                    {doc.footnotes > 0 && (
                      <li>
                        {t("import.doc.footnotes", { count: doc.footnotes })}
                      </li>
                    )}
                  </ul>
                ) : (
                  <ul className="space-y-1 text-[13px]">
                    <li>
                      {t("import.removed", {
                        count: result.removedLines.length,
                      })}
                    </li>
                    <li>
                      {t("import.joined", { count: result.joinedWords.length })}
                      {result.joinedWords.length > 0 && (
                        <span className="text-graphite">
                          {" "}
                          ({result.joinedWords.slice(0, 6).join(", ")}
                          {result.joinedWords.length > 6 ? "…" : ""})
                        </span>
                      )}
                    </li>
                    {doubtful.length > 0 && (
                      <li className="text-pencil-red">
                        {t("import.doubtful", { count: doubtful.length })}:{" "}
                        {doubtful.map((c) => `«${c.title}»`).join(", ")}
                      </li>
                    )}
                  </ul>
                )}
              </section>

              {scene && (
                <article className="manuscript">
                  <p className="mb-2 text-[12.5px] font-semibold text-graphite">
                    {t("import.preview")}
                  </p>
                  <div className="ProseMirror rounded-[2px] bg-paper text-[16px]! shadow-[0_0_0_1px_var(--color-rule)] px-6 py-5">
                    {scene.html
                      ? // Built by our own importer from escaped text: only <em>, <strong>, <br> and note markers.
                        scene.html
                          .slice(0, 8)
                          .map((h, i) => (
                            <p
                              key={i}
                              dangerouslySetInnerHTML={{ __html: h }}
                            />
                          ))
                      : scene.paragraphs
                          .slice(0, 8)
                          .map((p, i) => <p key={i}>{p}</p>)}
                    {scene.paragraphs.length > 8 && (
                      <p className="text-graphite italic">
                        {t("import.more", {
                          count: scene.paragraphs.length - 8,
                        })}
                      </p>
                    )}
                  </div>
                </article>
              )}
            </div>
          </div>
        )}

        <footer className="flex flex-wrap items-center gap-4 border-t border-rule px-6 py-3">
          {file && !documentFormat(file) && (
            <>
              <label className="flex items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={attach}
                  onChange={(e) => setAttach(e.target.checked)}
                  className="accent-pencil-blue"
                />
                {t("import.attach")}
              </label>
              <span
                className="flex items-center gap-1.5 text-[13px] text-graphite"
                title={t("import.aiHint")}
              >
                <Sparkles size={14} className="text-pencil-blue" aria-hidden />
                {t("import.ai")} <AiPlanBadge />
              </span>
            </>
          )}
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-3 py-1.5 text-[13.5px] hover:bg-desk-deep"
            >
              {t("import.cancel")}
            </button>
            <button
              type="button"
              disabled={!result || result.scanned || !scenes}
              onClick={() =>
                result &&
                file &&
                onImport(result, title, file, attach && !documentFormat(file))
              }
              className="rounded-md bg-ink px-3.5 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40"
            >
              {t("import.confirm", { count: scenes })}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
