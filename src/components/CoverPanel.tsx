import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { Segmented } from "./SettingsDialog";
import { coverDefault, swatches, type CoverDesign } from "../cover/design";
import { coverGeometry, type CoverGeometry } from "../cover/spec";
import { drawSpread, ebookCoverBlob, loadImage, printCoverPdf, printDpi } from "../cover/render";
import { download, fileName } from "../export/source";
import { fontIds, fontNames } from "../export/layout";

interface Props {
  title: string;
  author: string;
  cover?: CoverDesign;
  onCover: (c: CoverDesign) => void;
  /** Pages and trim size of the book as it is laid out for print (Export › PDF). */
  bookPages: () => Promise<{ pages: number; trim: { width: number; height: number } }>;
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
export function CoverPanel({ title, author, cover, onCover, bookPages }: Props) {
  const { t } = useTranslation();
  const d = cover ?? coverDefault;
  const set = (patch: Partial<CoverDesign>) => onCover({ ...d, ...patch });
  const text = useMemo(() => ({ title, author }), [title, author]);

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

  const saveEbook = async () => download(await ebookCoverBlob(d, text), fileName(`${title} – ${t("cover.ebookFile")}`, "jpg"));
  const savePrint = async () => {
    if (!geometry) return;
    const bytes = await printCoverPdf(d, text, geometry);
    await download(new Blob([bytes as BlobPart], { type: "application/pdf" }), fileName(`${title} – ${t("cover.printFile")}`, "pdf"));
  };

  const mm = (n: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(n);

  return (
    <section>
      <h2 className="font-display text-[26px] leading-tight font-medium">{t("cover.title")}</h2>
      <p className="mt-2 mb-6 max-w-[62ch] text-[14px] text-graphite">{t("cover.intro")}</p>

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="space-y-6">
          {/* Picture */}
          <div>
            <Label>{t("cover.picture")}</Label>
            <div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) set({ art: { src: await blobToDataUrl(f) }, artFit: d.artFit === "none" ? "full" : d.artFit });
                  }}
                />
                <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep">
                  <ImagePlus size={15} aria-hidden />
                  {t("cover.upload")}
                </button>
                <p className="mt-1.5 text-[12.5px] text-graphite">{t("cover.uploadHint")}</p>
              </div>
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
                  className="grid h-7 w-7 place-items-center rounded-full font-display text-[13px] shadow-[0_0_0_1px_var(--color-rule)] aria-pressed:shadow-[0_0_0_2px_var(--color-pencil-blue)]"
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
              className="w-full rounded-md border border-rule bg-paper px-2.5 py-1.5 font-book text-[14px] focus:border-pencil-blue focus:outline-none"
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
                  value={d.ingramSpine ?? ""}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(",", "."));
                    set({ ingramSpine: e.target.value && Number.isFinite(n) ? n : undefined });
                  }}
                  className="w-20 rounded-md border border-rule bg-paper px-2 py-0.5 text-right tabular-nums focus:border-pencil-blue focus:outline-none"
                />
                mm
                <span className="block w-full text-[12px] text-graphite">{t("cover.ingramHint")}</span>
              </label>
            )}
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
            <button type="button" disabled={!geometry} onClick={savePrint} className="rounded-md px-3 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep disabled:opacity-40">
              {t("cover.savePrint")}
            </button>
            <p className="text-[12px] leading-snug text-graphite">{t("cover.printNote")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
