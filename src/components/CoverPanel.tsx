import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImagePlus, LoaderCircle, Sparkles, Trash2 } from "lucide-react";
import { Segmented } from "./SettingsDialog";
import { isbnValid } from "../publish/package";
import { coverDefault, swatches, type CoverDesign } from "../cover/design";
import { coverGeometry, validIngramSpine, type CoverGeometry } from "../cover/spec";
import { drawSpread, ebookCoverBlob, loadImage, printCoverPdf, printDpi } from "../cover/render";
import { artProviders, makeArt, type ArtProvider } from "../ai/coverArt";
import { errorKind } from "../ai/research";
import { isDesktop } from "../desktop/tauriFs";
import { download, fileName } from "../export/source";
import { fontIds, fontNames } from "../export/layout";
import type { AiEvent } from "../ai/log";
import type { Settings } from "../settings";

interface Props {
  title: string;
  author: string;
  cover?: CoverDesign;
  onCover: (c: CoverDesign) => void;
  settings: Settings;
  /** Pages and trim size of the book as it is laid out for print (Export › PDF). */
  /** The print ISBN from Book › Publish: needed to draw the barcode. */
  isbn?: string;
  bookPages: () => Promise<{ pages: number; trim: { width: number; height: number } }>;
  onLog: (e: Omit<AiEvent, "id" | "at">) => void;
  onSetup: () => void;
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

const Label = ({ children }: { children: React.ReactNode }) => <p className="mb-1.5 text-[12.5px] font-semibold text-graphite">{children}</p>;

/**
 * The cover: a picture (the writer's, an AI's, or none), the title and author set in the book's typeface,
 * the writer's back-cover text, and the print spread measured for KDP, IngramSpark or Lulu.
 */
export function CoverPanel({ title, author, cover, onCover, settings, bookPages, isbn, onLog, onSetup }: Props) {
  const { t } = useTranslation();
  const d = cover ?? coverDefault;
  const needsIngramSpine = d.platform === "ingram" && !validIngramSpine(d.ingramSpine);
  const [spineInput, setSpineInput] = useState<string | null>(null);
  const set = (patch: Partial<CoverDesign>) => onCover({ ...d, ...patch });
  const printIsbn = isbn && isbnValid(isbn) ? isbn : undefined;
  const text = useMemo(() => ({ title, author, isbn: printIsbn }), [title, author, printIsbn]);

  const [book, setBook] = useState<{ pages: number; trim: { width: number; height: number } } | null>(null);
  useEffect(() => {
    let alive = true;
    void bookPages().then((b) => alive && setBook(b), () => alive && setBook(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const geometry: CoverGeometry | null = useMemo(
    () => (book ? coverGeometry({ platform: d.platform, trim: book.trim, pages: book.pages, paper: d.paper, ingramSpine: d.ingramSpine }) : null),
    [book, d.platform, d.paper, d.ingramSpine],
  );

  // Previews: the ebook front and the print spread, redrawn a moment after each change.
  const [view, setView] = useState<"ebook" | "print">("ebook");
  const [preview, setPreview] = useState<string | null>(null);
  const [dpi, setDpi] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    const id = window.setTimeout(async () => {
      try {
        if (view === "ebook") {
          url = URL.createObjectURL(await ebookCoverBlob(d, text));
        } else if (geometry) {
          const canvas = await drawSpread(d, text, geometry, 4);
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
          if (blob) url = URL.createObjectURL(blob);
        }
        if (alive) setPreview(url);
        if (d.art && geometry) {
          const img = await loadImage(d.art.src);
          if (alive) setDpi(printDpi(img, geometry, d.artFit));
        } else if (alive) setDpi(null);
      } catch (e) {
        console.error(e);
      }
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(id);
      if (url) URL.revokeObjectURL(url);
    };
  }, [d, text, view, geometry]);

  // The picture.
  const fileInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<"upload" | "ai">(d.art?.source ?? "upload");
  const [prompt, setPrompt] = useState(d.art?.prompt ?? "");
  const [proposal, setProposal] = useState<{ src: string; by: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const provider: ArtProvider = settings.coverArt.provider;
  const info = artProviders.find((p) => p.id === provider)!;
  const needsDesktop = info.desktopOnly && !isDesktop();

  const generate = async () => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy(true);
    setError(null);
    try {
      const art = await makeArt({
        provider,
        description: prompt,
        key: info.keyOf ? settings.apiKeys[info.keyOf] : undefined,
        model: settings.coverArt.models[provider],
        url: settings.coverArt.localUrl,
        signal: ctl.signal,
      });
      const src = await blobToDataUrl(art.blob);
      setProposal({ src, by: art.by });
      onLog({ role: "cover", by: art.by, about: "cover", what: prompt.slice(0, 80), outcome: "proposed" });
    } catch (e) {
      if (ctl.signal.aborted) return;
      console.warn("[cover]", e);
      setError(String((e as Error).message) === "missing key" ? "missing-key" : errorKind(e));
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  const keep = () => {
    if (!proposal) return;
    set({ art: { src: proposal.src, source: "ai", by: proposal.by, prompt }, artFit: d.artFit === "none" ? "full" : d.artFit });
    onLog({ role: "cover", by: proposal.by, about: "cover", what: prompt.slice(0, 80), outcome: "kept" });
    setProposal(null);
  };
  const discard = () => {
    if (!proposal) return;
    onLog({ role: "cover", by: proposal.by, about: "cover", what: prompt.slice(0, 80), outcome: "discarded" });
    setProposal(null);
  };

  const saveEbook = async () => download(await ebookCoverBlob(d, text), fileName(`${title} – ${t("cover.ebookFile")}`, "jpg"));
  const savePrint = async () => {
    if (!geometry || needsIngramSpine) return;
    const bytes = await printCoverPdf(d, text, geometry, { cmyk: d.platform === "ingram" });
    await download(new Blob([bytes as BlobPart], { type: "application/pdf" }), fileName(`${title} – ${t("cover.printFile")}`, "pdf"));
  };

  const mm = (n: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(n);

  return (
    <section>
      <h2 className="text-[26px] leading-tight font-medium">{t("cover.title")}</h2>
      <p className="mt-2 mb-6 max-w-[62ch] text-[14px] text-graphite">{t("cover.intro")}</p>

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="space-y-6">
          {/* Picture */}
          <div>
            <Label>{t("cover.picture")}</Label>
            <Segmented
              value={source}
              onChange={setSource}
              options={[
                { value: "upload", label: t("cover.sources.upload") },
                { value: "ai", label: t("cover.sources.ai") },
              ]}
            />
            {source === "upload" && (
              <div className="mt-3">
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) set({ art: { src: await blobToDataUrl(f), source: "upload" }, artFit: d.artFit === "none" ? "full" : d.artFit });
                  }}
                />
                <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep">
                  <ImagePlus size={15} aria-hidden />
                  {t("cover.upload")}
                </button>
                <p className="mt-1.5 text-[12.5px] text-graphite">{t("cover.uploadHint")}</p>
              </div>
            )}
            {source === "ai" && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  aria-label={t("cover.describe")}
                  placeholder={t("cover.describePlaceholder")}
                  className="w-full rounded-md border border-rule bg-paper px-2.5 py-1.5 text-[13.5px] focus:border-pencil-blue focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !prompt.trim() || needsDesktop}
                    onClick={generate}
                    className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40"
                  >
                    {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} aria-hidden />}
                    {busy ? t("cover.generating") : t("cover.generate")}
                  </button>
                  {busy && (
                    <button type="button" onClick={() => (abort.current?.abort(), setBusy(false))} className="rounded-md px-2 py-1 text-[13px] hover:bg-desk-deep">
                      {t("cover.stop")}
                    </button>
                  )}
                  <span className="text-[12.5px] text-graphite">
                    {provider === "local" ? t("cover.withLocal", { url: settings.coverArt.localUrl }) : t("cover.with", { model: settings.coverArt.models[provider] || info.model })}{" "}
                    <button type="button" onClick={onSetup} className="underline underline-offset-2 hover:text-ink">
                      {t("cover.change")}
                    </button>
                  </span>
                </div>
                {needsDesktop && <p className="text-[12.5px] text-pencil-red">{t("cover.desktopOnly")}</p>}
                {error && (
                  <p className="text-[12.5px] text-pencil-red">
                    {error === "missing-key" ? t("research.noKey") : provider === "local" && error === "network" ? t("cover.localDown", { url: settings.coverArt.localUrl }) : t(`research.errors.${error}`)}
                  </p>
                )}
                <p className="text-[12px] leading-snug text-graphite">{t("cover.aiNote")}</p>
                {proposal && (
                  <div className="flex items-end gap-3 rounded-md border border-rule p-2">
                    <img src={proposal.src} alt={t("cover.proposalAlt")} className="h-40 rounded-sm" />
                    <div className="space-y-1.5">
                      <p className="text-[12.5px] text-graphite">{t("cover.proposalBy", { model: proposal.by })}</p>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={keep} className="rounded-md bg-ink px-2.5 py-1 text-[13px] text-paper">
                          {t("cover.keep")}
                        </button>
                        <button type="button" onClick={discard} className="rounded-md px-2.5 py-1 text-[13px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep">
                          {t("cover.discard")}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            {d.art && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Segmented
                  value={d.artFit}
                  onChange={(artFit) => set({ artFit })}
                  options={(["full", "band", "none"] as const).map((v) => ({ value: v, label: t(`cover.fit.${v}`) }))}
                />
                <button type="button" onClick={() => set({ art: undefined })} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] text-graphite hover:bg-desk-deep hover:text-ink">
                  <Trash2 size={13} aria-hidden />
                  {t("cover.removePicture")}
                </button>
                {d.art.source === "ai" && <span className="text-[12px] text-graphite">{t("cover.madeBy", { model: d.art.by })}</span>}
              </div>
            )}
          </div>

          {/* Words and type */}
          <div className="space-y-3">
            <Label>{t("cover.words")}</Label>
            <p className="text-[13px] text-graphite">{t("cover.fromProject", { title, author: author || t("cover.noAuthor") })}</p>
            <input
              value={d.subtitle}
              onChange={(e) => set({ subtitle: e.target.value })}
              placeholder={t("cover.subtitle")}
              aria-label={t("cover.subtitle")}
              className="w-full rounded-md border border-rule bg-paper px-2.5 py-1 text-[13.5px] focus:border-pencil-blue focus:outline-none"
            />
            <div className="flex flex-wrap gap-3">
              <Segmented value={d.titlePosition} onChange={(titlePosition) => set({ titlePosition })} options={(["top", "middle", "bottom"] as const).map((v) => ({ value: v, label: t(`cover.position.${v}`) }))} />
              <Segmented value={d.font} onChange={(font) => set({ font })} options={fontIds.filter((f) => f !== "courier").map((f) => ({ value: f, label: fontNames[f] }))} />
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("cover.colours")}>
              {swatches.map(([bg, ink]) => (
                <button
                  key={bg + ink}
                  type="button"
                  aria-label={t("cover.swatch", { bg, ink })}
                  aria-pressed={d.background === bg && d.ink === ink}
                  onClick={() => set({ background: bg, ink })}
                  className="grid h-7 w-7 place-items-center rounded-full text-[13px] shadow-[0_0_0_1px_var(--color-rule)] aria-pressed:shadow-[0_0_0_2px_var(--color-pencil-blue)]"
                  style={{ background: bg, color: ink }}
                >
                  A
                </button>
              ))}
              <label className="ml-2 flex items-center gap-1 text-[12.5px] text-graphite">
                {t("cover.background")}
                <input type="color" value={d.background} onChange={(e) => set({ background: e.target.value })} className="h-6 w-8" />
              </label>
              <label className="flex items-center gap-1 text-[12.5px] text-graphite">
                {t("cover.ink")}
                <input type="color" value={d.ink} onChange={(e) => set({ ink: e.target.value })} className="h-6 w-8" />
              </label>
            </div>
          </div>

          {/* Back */}
          <div>
            <Label>{t("cover.back")}</Label>
            <textarea
              value={d.blurb}
              onChange={(e) => set({ blurb: e.target.value })}
              rows={5}
              aria-label={t("cover.back")}
              placeholder={t("cover.backPlaceholder")}
              className="w-full rounded-md border border-rule bg-paper px-2.5 py-1.5 text-[14px] focus:border-pencil-blue focus:outline-none"
            />
          </div>

          {/* Print */}
          <div className="space-y-3">
            <Label>{t("cover.print")}</Label>
            <Segmented value={d.platform} onChange={(platform) => set({ platform })} options={(["kdp", "ingram", "lulu"] as const).map((v) => ({ value: v, label: t(`cover.platforms.${v}`) }))} />
            {d.platform === "kdp" && (
              <div>
                <Segmented value={d.paper} onChange={(paper) => set({ paper })} options={(["white", "cream", "color"] as const).map((v) => ({ value: v, label: t(`cover.papers.${v}`) }))} />
              </div>
            )}
            {d.platform === "ingram" && (
              <label className="flex flex-wrap items-center gap-2 text-[13px]">
                {t("cover.ingramSpine")}
                <input
                  inputMode="decimal"
                  value={spineInput ?? d.ingramSpine ?? ""}
                  onChange={(e) => {
                    const input = e.target.value;
                    setSpineInput(input);
                    const width = Number(input.replace(",", "."));
                    set({ ingramSpine: validIngramSpine(width) ? width : undefined });
                  }}
                  onBlur={() => setSpineInput(null)}
                  className="w-20 rounded-md border border-rule bg-paper px-2 py-0.5 text-right tabular-nums focus:border-pencil-blue focus:outline-none"
                />
                mm
                <span className="block w-full text-[12px] text-graphite">{t("cover.ingramHint")}</span>
              </label>
            )}
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              {t("cover.spineDirection")}
              <Segmented
                value={d.spineDirection ?? "down"}
                onChange={(spineDirection) => set({ spineDirection })}
                options={(["down", "up"] as const).map((v) => ({ value: v, label: t(`cover.spine.${v}`) }))}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              {t("cover.barcode")}
              <Segmented
                value={d.drawBarcode && printIsbn ? "draw" : "platform"}
                onChange={(v) => set({ drawBarcode: v === "draw" })}
                options={[
                  { value: "platform", label: t("cover.barcodes.platform") },
                  ...(printIsbn ? [{ value: "draw" as const, label: t("cover.barcodes.draw") }] : []),
                ]}
              />
              {!printIsbn && <span className="block w-full text-[12px] text-graphite">{t("cover.barcodeNeedsIsbn")}</span>}
              {d.drawBarcode && printIsbn && d.platform === "kdp" && <span className="block w-full text-[12px] text-graphite">{t("cover.barcodeKdp")}</span>}
            </div>
            {book && geometry ? (
              <p className="text-[13px] text-graphite">
                {t("cover.measures", {
                  pages: book.pages,
                  trim: `${mm(book.trim.width)} × ${mm(book.trim.height)}`,
                  spine: mm(geometry.spine),
                  size: `${mm(geometry.width)} × ${mm(geometry.height)}`,
                })}{" "}
                {!geometry.spineText && t("cover.noSpineText")}
              </p>
            ) : (
              <p className="text-[13px] text-graphite">{t("cover.measuring")}</p>
            )}
            {dpi !== null && dpi < 300 && <p className="text-[12.5px] text-pencil-red">{t("cover.lowDpi", { dpi })}</p>}
            {d.art?.source === "ai" && d.platform === "kdp" && <p className="text-[12.5px] text-graphite">{t("cover.kdpDisclose")}</p>}
          </div>
        </div>

        {/* Preview */}
        <div className="md:sticky md:top-0 md:self-start">
          <Segmented value={view} onChange={setView} options={[{ value: "ebook", label: t("cover.views.ebook") }, { value: "print", label: t("cover.views.print") }]} />
          <div className="mt-3 grid min-h-64 place-items-center rounded-md bg-desk-deep p-3">
            {preview ? <img src={preview} alt={t("cover.previewAlt")} className="max-h-[28rem] w-full object-contain shadow-[0_8px_24px_-10px_rgb(0_0_0/0.5)]" /> : <LoaderCircle size={18} className="animate-spin text-graphite" aria-label={t("cover.drawing")} />}
          </div>
          <div className="mt-3 flex flex-col gap-1.5">
            <button type="button" onClick={saveEbook} className="rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper">
              {t("cover.saveEbook")}
            </button>
            <button type="button" disabled={!geometry || needsIngramSpine} onClick={savePrint} className="rounded-md px-3 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep disabled:opacity-40">
              {t("cover.savePrint")}
            </button>
            <p className="text-[12px] leading-snug text-graphite">{t(needsIngramSpine ? "cover.ingramPreview" : d.platform === "ingram" ? "cover.printNoteCmyk" : "cover.printNote")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
