import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BookDown, ExternalLink, Library, LoaderCircle, Package, Tablet } from "lucide-react";
import { Segmented } from "./SettingsDialog";
import { ShareSection } from "./ShareSection";
import type { Settings } from "../settings";
import {
  isbnValid,
  keywordList,
  publishDefault,
  storeFiles,
  storePackage,
  stores,
  storeUrls,
  type FileKind,
  type PublishInfo,
  type Store,
} from "../publish/package";
import { addToCalibre, openUrl, sendToKindle, type CalibreOutcome } from "../publish/handoff";
import { download, fileName } from "../export/source";
import { isDesktop } from "../desktop/tauriFs";
import type { CoverDesign } from "../cover/design";
import { validIngramSpine } from "../cover/spec";
import type { PrintLayout } from "../export/layout";

interface Props {
  title: string;
  author: string;
  language: string;
  info?: PublishInfo;
  onInfo: (i: PublishInfo) => void;
  cover?: CoverDesign;
  printLayout?: PrintLayout;
  build: (kind: FileKind, store?: Store) => Promise<Uint8Array>;
  onCover: () => void;
  settings: Settings;
  onSetupLinks: () => void;
}

const Label = ({ children }: { children: React.ReactNode }) => <p className="mb-1.5 text-[12.5px] font-semibold text-graphite">{children}</p>;
const field = "w-full rounded-md border border-rule bg-paper px-2.5 py-1 text-[13.5px] focus:border-pencil-blue focus:outline-none";

/** A4 or Letter: a manuscript to send to a publisher, not a book to print. */
const isManuscriptPage = (l?: PrintLayout) => !l || (Math.round(l.page.width) === 210 && Math.round(l.page.height) === 297) || (Math.round(l.page.width) === 216 && Math.round(l.page.height) === 279);

/**
 * Publish: the files each store asks for, checked and named, with the details ready to paste;
 * and the book handed to the writer's own reading devices and library (Kindle, Calibre).
 */
export function PublishPanel({ title, author, language, info, onInfo, cover, printLayout, build, onCover, settings, onSetupLinks }: Props) {
  const { t } = useTranslation();
  const p = info ?? publishDefault;
  const set = (patch: Partial<PublishInfo>) => onInfo({ ...p, ...patch });
  const [store, setStore] = useState<Store>("kdp");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const description = p.description.trim() || cover?.blurb.trim() || "";
  const keywords = keywordList(p.keywords);
  const files = storeFiles[store];
  const aiCover = cover?.art?.source === "ai";
  const needsIngramSpine = store === "ingram" && !validIngramSpine(cover?.ingramSpine);

  // What is missing or wrong before uploading: the stores would refuse it, or the reader would see it.
  const checks: string[] = [];
  if (!author.trim()) checks.push(t("publish.checks.author"));
  if (!description) checks.push(t("publish.checks.description"));
  if (store === "kdp" && keywords.length > 7) checks.push(t("publish.checks.keywords", { count: keywords.length }));
  if (p.isbnEbook && !isbnValid(p.isbnEbook)) checks.push(t("publish.checks.isbn", { isbn: p.isbnEbook }));
  if (p.isbnPrint && !isbnValid(p.isbnPrint)) checks.push(t("publish.checks.isbn", { isbn: p.isbnPrint }));
  if (files.includes("interior") && isManuscriptPage(printLayout)) checks.push(t("publish.checks.manuscriptLayout"));
  if (store === "ingram" && !p.isbnPrint) checks.push(t("publish.checks.ingramIsbn"));
  if (needsIngramSpine) checks.push(t("publish.checks.ingramSpine"));
  if (!cover) checks.push(t("publish.checks.noCover"));

  const names: Record<FileKind, string> = {
    epub: fileName(title, "epub"),
    coverJpg: fileName(`${title} – ${t("publish.files.coverJpg")}`, "jpg"),
    interior: fileName(`${title} – ${t("publish.files.interior")}`, "pdf"),
    coverPdf: fileName(`${title} – ${t("publish.files.coverPdf")}`, "pdf"),
  };

  const details = () => {
    const rows = [
      [t("publish.details.title"), title],
      [t("publish.details.subtitle"), cover?.subtitle ?? ""],
      [t("publish.details.author"), author],
      [t("publish.details.language"), language],
      [t("publish.details.isbnEbook"), p.isbnEbook],
      [t("publish.details.isbnPrint"), p.isbnPrint],
      [t("publish.details.keywords"), keywords.join("\n")],
      [t("publish.details.categories"), p.categories.trim()],
      [t("publish.details.description"), description],
      [t("publish.details.ai"), t(aiCover ? "publish.details.aiCover" : "publish.details.aiNone")],
    ];
    return rows.map(([k, v]) => `${k}\n${v || "—"}\n`).join("\n");
  };

  const run = async (id: string, job: () => Promise<void>) => {
    setBusy(id);
    setNote(null);
    try {
      await job();
    } catch (e) {
      console.error(e);
      setNote(t("publish.failed"));
    } finally {
      setBusy(null);
    }
  };

  const makePackage = () =>
    run("package", async () => {
      const built: Partial<Record<FileKind, Uint8Array>> = {};
      for (const kind of files) built[kind] = await build(kind, store);
      const readme = [
        t(`publish.readme.${store}`, { url: storeUrls[store] }),
        aiCover && store === "kdp" ? `\n${t("publish.readme.kdpAi")}` : "",
        checks.length ? `\n${t("publish.readme.checks")}\n${checks.map((c) => `- ${c}`).join("\n")}` : "",
      ].join("\n");
      const zip = storePackage(built, names, { readmeName: `${t("publish.files.readme")}.txt`, readme, detailsName: `${t("publish.files.details")}.txt`, details: details() });
      await download(new Blob([zip as BlobPart], { type: "application/zip" }), fileName(`${title} – ${t(`publish.stores.${store}`)}`, "zip"));
    });

  const kindle = () =>
    run("kindle", async () => {
      const how = await sendToKindle(await build("epub"), names.epub, language);
      setNote(t(`publish.kindle.${how}`));
    });

  const calibre = () =>
    run("calibre", async () => {
      const outcome: CalibreOutcome = await addToCalibre(await build("epub"), names.epub);
      setNote(t(`publish.calibre.${outcome}`));
    });

  return (
    <section>
      <h2 className="text-[26px] leading-tight font-medium">{t("publish.title")}</h2>
      <p className="mt-2 mb-6 max-w-[62ch] text-[14px] text-graphite">{t("publish.intro")}</p>

      <div className="space-y-6">
        {/* Details */}
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block md:col-span-2">
            <Label>{t("publish.description")}</Label>
            <textarea
              value={p.description}
              onChange={(e) => set({ description: e.target.value })}
              rows={4}
              placeholder={cover?.blurb.trim() ? t("publish.descriptionFromBack") : t("publish.descriptionPlaceholder")}
              className={`${field} text-[14px]`}
            />
          </label>
          <label className="block">
            <Label>{t("publish.keywords")}</Label>
            <textarea value={p.keywords} onChange={(e) => set({ keywords: e.target.value })} rows={4} placeholder={t("publish.keywordsPlaceholder")} className={field} />
            <span className="mt-1 block text-[12px] text-graphite">{t("publish.keywordsHint", { count: keywords.length })}</span>
          </label>
          <label className="block">
            <Label>{t("publish.categories")}</Label>
            <textarea value={p.categories} onChange={(e) => set({ categories: e.target.value })} rows={4} placeholder={t("publish.categoriesPlaceholder")} className={field} />
          </label>
          <label className="block">
            <Label>{t("publish.isbnEbook")}</Label>
            <input value={p.isbnEbook} onChange={(e) => set({ isbnEbook: e.target.value })} placeholder="978…" className={`${field} font-mono`} />
          </label>
          <label className="block">
            <Label>{t("publish.isbnPrint")}</Label>
            <input value={p.isbnPrint} onChange={(e) => set({ isbnPrint: e.target.value })} placeholder="978…" className={`${field} font-mono`} />
          </label>
        </div>

        {/* Stores */}
        <div>
          <Label>{t("publish.store")}</Label>
          <Segmented value={store} onChange={setStore} options={stores.map((s) => ({ value: s, label: t(`publish.stores.${s}`) }))} />
          <p className="mt-2 max-w-[62ch] text-[13px] text-graphite">{t(`publish.about.${store}`)}</p>
          <ul className="mt-3 space-y-1 text-[13.5px]">
            {files.map((f) => (
              <li key={f} className="flex items-baseline gap-2">
                <span className="font-mono text-[12.5px]">{names[f]}</span>
                <span className="text-[12.5px] text-graphite">{t(`publish.fileHints.${f}`)}</span>
              </li>
            ))}
          </ul>
          {checks.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-md bg-red-wash px-3 py-2 text-[13px]">
              {checks.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          {(!cover || needsIngramSpine) && (
            <button type="button" onClick={onCover} className="mt-2 text-[13px] underline underline-offset-2">
              {t("publish.makeCover")}
            </button>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={!!busy || needsIngramSpine} onClick={makePackage} className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-paper disabled:opacity-40">
              {busy === "package" ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Package size={14} aria-hidden />}
              {t("publish.package")}
            </button>
            <button type="button" onClick={() => void openUrl(storeUrls[store])} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep">
              <ExternalLink size={14} aria-hidden />
              {t("publish.open", { store: t(`publish.stores.${store}`) })}
            </button>
          </div>
        </div>

        {/* Reading devices */}
        <div>
          <Label>{t("publish.devices")}</Label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={kindle} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep disabled:opacity-40">
              {busy === "kindle" ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Tablet size={14} aria-hidden />}
              {t("publish.kindle.button")}
            </button>
            <button type="button" disabled={!!busy} onClick={calibre} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep disabled:opacity-40">
              {busy === "calibre" ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Library size={14} aria-hidden />}
              {t("publish.calibre.button")}
            </button>
            <button type="button" disabled={!!busy} onClick={() => run("epub", async () => void (await download(new Blob([(await build("epub")) as BlobPart], { type: "application/epub+zip" }), names.epub)))} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] shadow-[0_0_0_1px_var(--color-rule)] hover:bg-desk-deep disabled:opacity-40">
              <BookDown size={14} aria-hidden />
              {t("publish.epubOnly")}
            </button>
          </div>
          <p className="mt-2 max-w-[62ch] text-[12.5px] text-graphite">{t(isDesktop() ? "publish.devicesHint" : "publish.devicesHintBrowser")}</p>
          {note && <p className="mt-2 text-[13px]" role="status">{note}</p>}
        </div>

        <ShareSection settings={settings} title={title} language={language} suggestion={info?.description || cover?.blurb || ""} onSetup={onSetupLinks} />
      </div>
    </section>
  );
}
